import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// Starts the whole app on the test database (vitest.config.e2e.ts) with empty tables and ids from 1
export async function startTestApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app: INestApplication<App> = moduleRef.createNestApplication();
  await app.init();
  const prisma = app.get(PrismaService);
  await prisma.$executeRawUnsafe(
    'TRUNCATE "StockMovement", "WriteOff", "Delivery", "ProductSupplier", "Product", "Supplier", "Category", "User" RESTART IDENTITY',
  );
  return { app, prisma };
}
