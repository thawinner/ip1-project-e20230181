# ShopStock ERD

Eight tables and seven entities: User, Category, Supplier, Product, Delivery, WriteOff and StockMovement.
ProductSupplier is a plain bridge table, not an entity. There are ten one-to-many (1-N) relations, one
many-to-many (M-N) and one one-to-one (1-1). Field rules are in [api-contract.md](api-contract.md).

## ER diagram

The concepts: entities (rectangles), relationships (diamonds) with their cardinality, and attributes (ovals; the
key underlined, derived values dashed). The many-to-many relationship *sells* has its own attribute, `isPreferred`.

![ShopStock ER diagram: entities, relationships and attributes](er-diagram.png)

## Relational model

The ER diagram as tables: each entity is a table, *sells* becomes the bridge table ProductSupplier, and every
other relationship is a foreign key. Crow's-foot ends show how many rows take part on each side.

![ShopStock relational model: tables, primary and foreign keys](relational-model.png)

## Database diagram

The tables as PostgreSQL stores them, with each column's data type; `null` marks a column that may be empty.

![ShopStock database diagram: columns with data types and keys](database-diagram.png)

## Relations

### One-to-many (1-N)

The foreign key is in the table on the "many" side.

| Relation | Foreign key | Required | Delete the "one" side while rows point to it |
| --- | --- | --- | --- |
| Category → Product | `Product.categoryId` | Yes | Refused: "Move or delete its products first" (409) |
| Supplier → Delivery | `Delivery.supplierId` | Yes | Refused: "Move or delete its products first" (409) |
| User → Delivery (received) | `Delivery.receivedById` | Yes | Users are never deleted, only deactivated |
| Delivery → StockMovement (lines) | `StockMovement.deliveryId` | No (`PURCHASE` only) | Deliveries are never deleted |
| Product → StockMovement | `StockMovement.productId` | Yes | Refused: "Archive it instead" (409) |
| User → StockMovement | `StockMovement.userId` | Yes | Users are never deleted, only deactivated |
| Product → WriteOff | `WriteOff.productId` | Yes | Refused: "Archive it instead" (409) |
| User → WriteOff (requested) | `WriteOff.requestedById` | Yes | Users are never deleted, only deactivated |
| User → WriteOff (reviewed) | `WriteOff.reviewedById` | No | Users are never deleted, only deactivated |
| Supplier → WriteOff (returned to) | `WriteOff.supplierId` | No (`RETURN_TO_SUPPLIER` only) | Refused: "Move or delete its products first" (409) |

### Many-to-many (M-N)

| Relation | Bridge table | Keys in the bridge | Extra column | Delete |
| --- | --- | --- | --- | --- |
| Product ↔ Supplier | ProductSupplier | `productId` + `supplierId` (together the primary key) | `isPreferred` | Deleting a product removes its links; deleting a supplier on a list is refused (409) |

One product can be bought from several suppliers and one supplier sells many products. The bridge has no id of its
own: one row means "this supplier sells this product", and a pair can be there only once. One supplier per product
is preferred: the reorder list groups by it and new deliveries are preset to it.

Two more M-N relations exist through an entity rather than a plain bridge: Product ↔ User (who moved what) and
Product ↔ Delivery (which products arrived on which delivery), both through StockMovement.

### One-to-one (1-1)

| Relation | Foreign key | Meaning |
| --- | --- | --- |
| WriteOff ↔ StockMovement | `StockMovement.writeOffId` (unique) | An approved write-off creates exactly one movement; a movement comes from at most one write-off |

Both sides are optional (1 : 0..1): a pending or rejected write-off has no movement, and most movements are not
write-offs.

## Documents and the ledger

StockMovement is the stock ledger: every row is a real change of a product's quantity, and `createdAt` is when the
stock changed. The two documents around it record why:

- A **Delivery** is what arrived: one supplier, one invoice and one or more product lines. Each line is a
  `PURCHASE` movement with `deliveryId`, so the supplier and invoice are stored once.
- A **WriteOff** is a request to take goods out as damaged, expired or returned to a supplier. It waits as
  `PENDING`; only when a manager approves it does it create its movement. A rejected request never touches the
  ledger.

## Rules the database checks

The API checks every rule first and gives the message; the database refuses anything that still gets through,
for example two requests at the same moment.

- Unique: `User.username`, `User.phone`, `Product.sku`; `Category.name` and `Supplier.name` ignoring case (a unique
  index on `lower(name)`); each product–supplier pair once; one preferred supplier per product (a unique index on
  `productId` where `isPreferred`); one movement per write-off (`StockMovement.writeOffId`).
- Checks: `Product.quantity >= 0`, `costPrice >= 0`, `reorderLevel >= 0`, `targetLevel > reorderLevel`;
  `StockMovement.change <> 0`, `quantityAfter >= 0`; `WriteOff.quantity` from 1 to 10,000.
- Foreign keys refuse a delete while rows point to the row (`restrict`), except the product–supplier links of a
  deleted product; enums refuse values outside their list.
- Indexes for the lists: `Product(categoryId)`, `ProductSupplier(supplierId)`, `Delivery(supplierId)`,
  `Delivery(receivedAt)`, `WriteOff(status)`, `WriteOff(productId, createdAt)`,
  `StockMovement(productId, createdAt)`, `StockMovement(userId, createdAt)`, `StockMovement(deliveryId)`.

## Normalization

The tables are in third normal form: each fact is stored once. A delivery's supplier and invoice live on the
delivery, not on each of its lines, and a write-off's note and review live on the write-off, not on its movement.
`unitCost` looks like a copy of `costPrice` but is not: it is the cost price on the day of the movement, so old
movements keep their value after a price change. Three values are stored on purpose although they could be
worked out: `Product.quantity` and `quantityAfter` (from the ledger), so lists and filters are fast, and the
`reason` of a write-off's movement (from the write-off), so every ledger row carries its reason and the reports
read one table. The server writes them in the same transaction as the movement.
