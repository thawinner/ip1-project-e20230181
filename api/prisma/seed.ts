// Fills the database from web/db.json (only read, never changed): npx prisma db seed
// It empties every table first, so it can run again; never point it at data you want to keep.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type {
  MovementType,
  Reason,
  Role,
  Unit,
  WriteOffReason,
  WriteOffStatus,
} from '../src/generated/prisma/enums.js';

interface Mock {
  users: {
    id: number;
    fullName: string;
    username: string;
    phone: string;
    role: Role;
    isActive: boolean;
    mustChangePassword: boolean;
    createdAt: string;
    updatedAt: string;
  }[];
  categories: {
    id: number;
    name: string;
    description: string;
    createdAt: string;
    updatedAt: string;
  }[];
  suppliers: {
    id: number;
    name: string;
    phone: string;
    email: string;
    address: string;
    createdAt: string;
    updatedAt: string;
  }[];
  products: {
    id: number;
    sku: string;
    name: string;
    categoryId: number;
    supplierIds: number[];
    preferredSupplierId: number | null;
    unit: Unit;
    costPrice: number;
    quantity: number;
    reorderLevel: number;
    targetLevel: number;
    isActive: boolean;
    imageUrl: string | null;
    createdAt: string;
    updatedAt: string;
  }[];
  deliveries: {
    id: number;
    supplierId: number;
    invoiceNo: string | null;
    receivedById: number;
    receivedAt: string;
  }[];
  'write-offs': {
    id: number;
    productId: number;
    reason: WriteOffReason;
    quantity: number;
    note: string;
    supplierId: number | null;
    status: WriteOffStatus;
    requestedById: number;
    createdAt: string;
    reviewedById: number | null;
    reviewedAt: string | null;
    rejectReason: string | null;
  }[];
  movements: {
    id: number;
    productId: number;
    userId: number;
    type: MovementType;
    reason: Reason | null;
    change: number;
    quantityAfter: number;
    unitCost: number;
    deliveryId: number | null;
    writeOffId: number | null;
    note: string | null;
    createdAt: string;
  }[];
  passwords: { userId: number; password: string }[];
}

const data = JSON.parse(
  readFileSync(new URL('../../web/db.json', import.meta.url), 'utf8'),
) as Mock;

// db.json dates are Phnom Penh time without a zone: "2026-09-01T08:00:00" is 01:00 UTC
const utc = (local: string) => new Date(`${local}+07:00`);
const utcOrNull = (local: string | null) => (local ? utc(local) : null);

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "StockMovement", "WriteOff", "Delivery", "ProductSupplier", "Product", "Supplier", "Category", "User" RESTART IDENTITY',
  );

  await prisma.user.createMany({
    data: data.users.map((u) => {
      const password = data.passwords.find((p) => p.userId === u.id);
      if (!password) throw new Error(`No password for user ${u.id}`);
      return {
        ...u,
        username: u.username.toLowerCase(),
        passwordHash: bcrypt.hashSync(password.password, 10),
        createdAt: utc(u.createdAt),
        updatedAt: utc(u.updatedAt),
      };
    }),
  });

  await prisma.category.createMany({
    data: data.categories.map((c) => ({
      ...c,
      createdAt: utc(c.createdAt),
      updatedAt: utc(c.updatedAt),
    })),
  });

  await prisma.supplier.createMany({
    data: data.suppliers.map((s) => ({
      ...s,
      createdAt: utc(s.createdAt),
      updatedAt: utc(s.updatedAt),
    })),
  });

  await prisma.product.createMany({
    data: data.products.map(({ supplierIds, preferredSupplierId, ...p }) => ({
      ...p,
      createdAt: utc(p.createdAt),
      updatedAt: utc(p.updatedAt),
    })),
  });

  // A product's supplierIds and preferredSupplierId become its rows in the bridge table
  await prisma.productSupplier.createMany({
    data: data.products.flatMap((p) =>
      p.supplierIds.map((supplierId) => ({
        productId: p.id,
        supplierId,
        isPreferred: supplierId === p.preferredSupplierId,
      })),
    ),
  });

  await prisma.delivery.createMany({
    data: data.deliveries.map((d) => ({ ...d, receivedAt: utc(d.receivedAt) })),
  });

  await prisma.writeOff.createMany({
    data: data['write-offs'].map((w) => ({
      ...w,
      createdAt: utc(w.createdAt),
      reviewedAt: utcOrNull(w.reviewedAt),
    })),
  });

  await prisma.stockMovement.createMany({
    data: data.movements.map((m) => ({ ...m, createdAt: utc(m.createdAt) })),
  });

  // The ids came from db.json, so move each id counter past the highest id: new rows continue after it
  for (const table of [
    'User',
    'Category',
    'Supplier',
    'Product',
    'Delivery',
    'WriteOff',
    'StockMovement',
  ]) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), (SELECT max(id) FROM "${table}"))`,
    );
  }
}

main()
  .then(async () => {
    console.log(
      `Seeded ${data.users.length} users, ${data.categories.length} categories, ${data.suppliers.length} suppliers, ` +
        `${data.products.length} products, ${data.deliveries.length} deliveries, ${data['write-offs'].length} write-offs, ` +
        `${data.movements.length} movements`,
    );
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
