# ShopStock

## Problem

Small shops in Phnom Penh keep extra stock in a storage room and track it in a notebook, so deliveries and goods taken to the shop are often not written down and nobody knows who moved what. The counts go wrong, and storage runs empty before anyone reorders.

## Users and roles

- **Storekeeper (Staff)**: searches products and sees what is left in storage; records deliveries in (one supplier and invoice, one or more products) and goods sent to the shop; asks to write off damaged, expired or returned goods, which waits for the manager's approval; sees their own movements and write-off requests with their status, and a dashboard with their work today and what is running low.
- **Manager**: does everything a storekeeper does, plus manages products, categories and suppliers; approves or rejects write-off requests; adjusts stock after counting a product; sees the reorder list, all movements, cost prices and the monthly report; adds, edits and deactivates storekeeper accounts.

## User stories

1. As a manager, I want to add a storekeeper account so that a new employee can use the system.
   Accepted when: the account is created with a name, username, phone number and temporary password; a username already in use shows "This username is already taken"; the storekeeper must set a new password at first login.
2. As a user, I want to log in so that I see the pages for my role.
   Accepted when: each role goes to its own home menu at / (the sections for that role: 4 for a storekeeper, 10 for the manager), with Today one tile away at /dashboard; a wrong username or password shows "Invalid username or password"; a deactivated account sees "This account is deactivated".
3. As a storekeeper, I want to search and filter products so that I can quickly see what is left in storage.
   Accepted when: the list shows 10 products per page; typing "coca" shows only products whose name or SKU contains "coca"; an empty result shows "No products match your search".
4. As a storekeeper, I want to record goods that arrive in storage so that the stock goes up.
   Accepted when: a whole quantity from 1 to 10,000 (PURCHASE or RETURN_FROM_SHOP) increases the quantity; 0, a negative number or a decimal shows "Quantity must be a whole number from 1 to 10,000"; a PURCHASE is recorded on a delivery with one supplier (preset to the product's preferred supplier), an optional invoice number and one or more products.
5. As a storekeeper, I want to record goods leaving storage so that the stock stays correct.
   Accepted when: TO_SHOP decreases the quantity at once; taking out more than is in stock shows "Not enough stock: only N left"; DAMAGED, EXPIRED or RETURN_TO_SUPPLIER is a write-off request with a note that waits for the manager's approval and changes the stock only when approved; a return to a supplier names the supplier.
6. As a storekeeper, I want to see my work and what is running low so that I can check my work at the end of a shift.
   Accepted when: my dashboard shows what I recorded today, my write-off requests waiting or rejected, and the products running low, with no cost price or stock value; I see only my own movements, newest first, and my write-off requests with their status; opening another storekeeper's movement shows the not-found page (404).
7. As a manager, I want to add, edit and archive products so that the catalogue matches what is in storage.
   Accepted when: a new product starts at quantity 0; it can be bought from one or more suppliers (or none yet), one of them preferred; a duplicate SKU shows "SKU already exists"; a product with movements can only be archived ("Archive it instead").
8. As a manager, I want to approve write-offs and correct a quantity after counting the shelf so that the system matches what is really in storage.
   Accepted when: approving a write-off request changes the stock, and rejecting needs a reason and leaves the stock as it is; counted 18 when the system says 20 saves an adjustment of −2 with a note; a count equal to the system shows "No difference to adjust".
9. As a manager, I want a reorder list and a monthly report so that I can reorder in time and see losses.
   Accepted when: products at or below their reorder level are grouped by their preferred supplier with a suggested order (3 left, target 20, order 17); the report shows stock in and out per category, the top 5 sent to the shop and losses; a month with no movements shows zeros.
10. As a manager, I want to manage staff accounts, categories and suppliers so that I control who uses the system and how products are grouped.
    Accepted when: I can deactivate a storekeeper but not myself ("You cannot deactivate your own account"); deleting a category or supplier that still has products (or, for a supplier, deliveries) shows "Move or delete its products first"; a storekeeper gets 403 on these actions.

## MVP scope

Must have: story 1, 2, 3, 4, 5, 6, 7, 8, 9, 10.
Nice to have: slow-moving products in the report, downloading the report as PDF or CSV, a product photo and a My profile page.
Cut from the MVP: stock counts that storekeepers submit and the manager approves. They needed another entity (StockCount), two more screens and an approval flow, which is too much for one person. The manager now adjusts stock directly after counting a product (story 8).

## Entities

| Entity        | Main attributes                                                                                                                   | Relations                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| User          | fullName, username, phone, passwordHash, role (STAFF, MANAGER), isActive, mustChangePassword, createdAt, updatedAt                | receives many Deliveries; requests and reviews many WriteOffs; makes many StockMovements                      |
| Category      | name, description, createdAt, updatedAt                                                                                           | has many Products                                                                                             |
| Supplier      | name, phone, email, address, createdAt, updatedAt                                                                                 | supplies many Products (many-to-many); has many Deliveries; receives many WriteOffs (returns)                 |
| Product       | sku, name, unit, costPrice, quantity, reorderLevel, targetLevel, isActive, imageUrl, createdAt, updatedAt                         | belongs to a Category; bought from many Suppliers (many-to-many, one preferred); has many StockMovements      |
| Delivery      | invoiceNo, receivedAt                                                                                                             | from one Supplier; received by a User; has one or more StockMovements (its lines)                             |
| WriteOff      | reason (DAMAGED, EXPIRED, RETURN_TO_SUPPLIER), quantity, note, status (PENDING, APPROVED, REJECTED), reviewedAt, rejectReason, createdAt | for a Product; requested by a User; reviewed by a manager; a Supplier for returns; creates one StockMovement when approved |
| StockMovement | type (IN, OUT, ADJUST), reason, change, quantityAfter, unitCost, note, createdAt                                                  | for a Product; made by a User; a line of a Delivery (PURCHASE) or the result of a WriteOff                    |

ProductSupplier (productId, supplierId, isPreferred) is the bridge table for Product–Supplier; it is not an entity of its own. StockMovement is the stock ledger: every row is a real change of the quantity.

## Stretch feature

Search + pagination.
What it does in this app: on the product list, storekeepers search by name or SKU (ignoring upper and lower case), filter by category, supplier and "low stock only", and see 10 products per page (at most 50); a page number below 1 returns 400, and an empty result shows "No products match your search".

## Changes after M0

Made in M2 (December 2026) while designing the database; the `m0` tag keeps the first version.

- Write-offs became their own entity, WriteOff: a request waits for approval, and only an approved one changes the stock. Before, pending and rejected write-offs were stored as stock movements that never changed the stock.
- Deliveries became their own entity, Delivery: one supplier and invoice with one or more products. Before, the supplier and invoice were repeated on every product line. Recording several products in one delivery moved from nice-to-have into story 4.
- A product can be bought from several suppliers, one of them preferred (bridge table ProductSupplier). The reorder list uses the preferred supplier.
- A return to a supplier names the supplier, and users, categories, suppliers and products keep when they were last changed.

## Repository

https://github.com/thawinner/ip1-project-e20230181
