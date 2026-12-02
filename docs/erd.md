# ShopStock ERD

Five entities with six one-to-many (1-N) relations. Two pairs of entities are also many-to-many (N-N) through
the bridge table StockMovement. Field rules are in [api-contract.md](api-contract.md).

![ShopStock ERD: User, Category, Supplier, Product and StockMovement with their columns and relations](erd.png)

## Relations

### One-to-many (1-N)

The foreign key is in the table on the "many" side.

| Relation | Type | Foreign key | Required | Delete the "one" side while rows point to it |
| --- | --- | --- | --- | --- |
| Category → Product | 1-N | `Product.categoryId` | Yes | Refused: "Move or delete its products first" (409) |
| Supplier → Product | 1-N | `Product.supplierId` | No | Refused: "Move or delete its products first" (409) |
| Product → StockMovement | 1-N | `StockMovement.productId` | Yes | Refused: "Archive it instead" (409) |
| User → StockMovement (recorded) | 1-N | `StockMovement.userId` | Yes | Users are never deleted, only deactivated |
| User → StockMovement (reviewed) | 1-N | `StockMovement.reviewedById` | No | Users are never deleted, only deactivated |
| Supplier → StockMovement (delivered) | 1-N | `StockMovement.supplierId` | No | Refused: "Move or delete its products first" (409) |

### Many-to-many (N-N)

| Relation | Type | Bridge table | Foreign keys in the bridge | One row means |
| --- | --- | --- | --- | --- |
| Product ↔ User | N-N | StockMovement | `productId`, `userId` | A user recorded one movement of a product |
| Product ↔ Supplier | N-N | StockMovement | `productId`, `supplierId` (`PURCHASE` only) | A supplier delivered a product once |

One user moves many products and one product is moved by many users; one supplier delivers many products and one
product can be delivered by different suppliers over time. Each N-N is stored as two 1-N relations to the bridge
table StockMovement (the rows above with `StockMovement`). Unlike a plain join table, StockMovement has its own
`id`, because the same user can move the same product many times, and each row keeps its own data (change, stock
after, unit cost, status, dates).

## Rules the database checks

The API checks every rule first and gives the message; the database refuses anything that still gets through,
for example two requests at the same moment.

- Unique: `User.username`, `User.phone`, `Product.sku`, and `Category.name`, `Supplier.name` ignoring case
  (a unique index on `lower(name)`).
- Checks: `Product.quantity >= 0`, `costPrice >= 0`, `reorderLevel >= 0`, `targetLevel > reorderLevel`.
- Foreign keys refuse a delete while rows point to the row (`restrict`); enums refuse values outside their list.
- Indexes for the lists: `Product(categoryId)`, `Product(supplierId)`, `StockMovement(productId, createdAt)`,
  `StockMovement(userId, createdAt)`, `StockMovement(status)`.

## When the stock changed

`createdAt` is when a movement was recorded. A storekeeper's write-off changes the stock later, when a manager
approves it, so `reviewedAt` keeps that time. Stock history and the monthly report order movements by the time
the stock changed: `reviewedAt` for an approved write-off, otherwise `createdAt`.

## Normalization

The tables are in third normal form: each value is stored once (a product keeps `categoryId`, not the category
name). Two columns look like copies but are not: `unitCost` is the cost price on the day of the movement, so old
movements keep their value after a price change, and `StockMovement.supplierId` is the supplier who really
delivered. `Product.quantity` and `quantityAfter` can be worked out from the movements; they are stored on
purpose so lists and filters are fast, and the server updates them in the same transaction as the movement.
