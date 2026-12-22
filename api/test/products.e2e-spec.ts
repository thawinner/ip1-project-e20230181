import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { startTestApp } from './test-app.js';

// Each test starts with empty tables (test/test-app.ts) plus 1 category and 2 suppliers
describe('Products (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const api = () => request(app.getHttpServer());

  const water = {
    sku: 'drk-0001',
    name: 'Water 500ml, case of 24',
    categoryId: 1,
    supplierIds: [1, 2],
    preferredSupplierId: 2,
    unit: 'CASE',
    costPrice: 4.8,
    reorderLevel: 10,
    targetLevel: 40,
  };

  beforeEach(async () => {
    ({ app, prisma } = await startTestApp());
    await prisma.category.create({ data: { name: 'Drinks' } });
    await prisma.supplier.createMany({
      data: [{ name: 'Lucky' }, { name: 'Smile' }],
    });
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST creates a product with its supplier links: 201', async () => {
    const res = await api().post('/products').send(water).expect(201);
    expect(res.body).toMatchObject({
      id: 1,
      sku: 'DRK-0001',
      supplierIds: [1, 2],
      preferredSupplierId: 2,
      costPrice: 4.8,
      quantity: 0,
      isActive: true,
      imageUrl: null,
    });
    const links = await prisma.productSupplier.findMany();
    expect(links).toHaveLength(2);
  });

  it('GET :id answers the product, 404 or 400', async () => {
    await api().post('/products').send(water);
    const res = await api().get('/products/1').expect(200);
    expect(res.body.preferredSupplierId).toBe(2);
    await api().get('/products/9').expect(404);
    await api().get('/products/abc').expect(400);
  });

  it('a SKU already used: 409 under sku', async () => {
    await api().post('/products').send(water);
    const res = await api()
      .post('/products')
      .send({ ...water, sku: 'DRK-0001', name: 'Other' })
      .expect(409);
    expect(res.body.fields).toEqual({ sku: 'SKU already exists' });
  });

  it('a missing category or supplier: 400, and nothing is saved', async () => {
    const noCategory = await api()
      .post('/products')
      .send({ ...water, categoryId: 9 })
      .expect(400);
    expect(noCategory.body.fields).toEqual({ categoryId: 'Choose a category' });
    const noSupplier = await api()
      .post('/products')
      .send({ ...water, supplierIds: [1, 9], preferredSupplierId: 1 })
      .expect(400);
    expect(noSupplier.body.fields).toEqual({
      supplierIds: 'Choose a supplier',
    });
    expect(await prisma.product.count()).toBe(0);
    expect(await prisma.productSupplier.count()).toBe(0);
  });

  it('PATCH changes the fields sent and replaces the supplier links', async () => {
    await api().post('/products').send(water);
    const res = await api()
      .patch('/products/1')
      .send({ costPrice: 5, supplierIds: [1], preferredSupplierId: 1 })
      .expect(200);
    expect(res.body).toMatchObject({
      name: water.name,
      costPrice: 5,
      supplierIds: [1],
      preferredSupplierId: 1,
    });
  });

  it('PATCH checks two-field rules against the saved product', async () => {
    await api().post('/products').send(water);
    const target = await api()
      .patch('/products/1')
      .send({ targetLevel: 10 })
      .expect(400);
    expect(target.body.fields).toEqual({
      targetLevel: 'Target level must be higher than the reorder level',
    });
    const preferred = await api()
      .patch('/products/1')
      .send({ supplierIds: [1] })
      .expect(400);
    expect(preferred.body.fields).toEqual({
      preferredSupplierId: 'Choose a preferred supplier',
    });
  });

  it('a failed PATCH changes nothing (one transaction)', async () => {
    await api().post('/products').send(water);
    await api()
      .patch('/products/1')
      .send({ name: 'New name', supplierIds: [1, 9], preferredSupplierId: 1 })
      .expect(400);
    const res = await api().get('/products/1');
    expect(res.body).toMatchObject({ name: water.name, supplierIds: [1, 2] });
  });

  it('archive and restore: 200 with isActive false, then true', async () => {
    await api().post('/products').send(water);
    const archived = await api().patch('/products/1/archive').expect(200);
    expect(archived.body.isActive).toBe(false);
    const restored = await api().patch('/products/1/restore').expect(200);
    expect(restored.body.isActive).toBe(true);
    await api().patch('/products/9/archive').expect(404);
  });

  it('DELETE: 204 and its links go too; 409 "Archive it instead" once it has a movement', async () => {
    await api().post('/products').send(water);
    await api()
      .post('/products')
      .send({ ...water, sku: 'DRK-0002', name: 'Cola' });
    await api().delete('/products/1').expect(204);
    expect(
      await prisma.productSupplier.count({ where: { productId: 1 } }),
    ).toBe(0);

    const user = await prisma.user.create({
      data: {
        fullName: 'Dara',
        username: 'dara',
        phone: '012345678',
        passwordHash: 'x',
      },
    });
    await prisma.stockMovement.create({
      data: {
        productId: 2,
        userId: user.id,
        type: 'ADJUST',
        change: 5,
        quantityAfter: 5,
        unitCost: 4.8,
        note: 'First count',
      },
    });
    const res = await api().delete('/products/2').expect(409);
    expect(res.body).toEqual({
      statusCode: 409,
      message: 'Archive it instead',
    });
  });
});
