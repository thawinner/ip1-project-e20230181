import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// Runs on the test database (vitest.config.e2e.ts); each test starts with empty tables and ids from 1
describe('Categories (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const api = () => request(app.getHttpServer());

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.$executeRawUnsafe(
      'TRUNCATE "StockMovement", "WriteOff", "Delivery", "ProductSupplier", "Product", "Supplier", "Category", "User" RESTART IDENTITY',
    );
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST creates a category: 201 with the id and dates in UTC', async () => {
    const res = await api()
      .post('/categories')
      .send({ name: ' Drinks ' })
      .expect(201);
    expect(res.body).toMatchObject({ id: 1, name: 'Drinks', description: '' });
    expect(res.body.createdAt).toMatch(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
    );
  });

  it('GET lists them sorted by name, and GET :id answers one', async () => {
    await api().post('/categories').send({ name: 'Snacks' });
    await api().post('/categories').send({ name: 'Drinks' });
    const list = await api().get('/categories').expect(200);
    expect(list.body.map((c: { name: string }) => c.name)).toEqual([
      'Drinks',
      'Snacks',
    ]);
    const one = await api().get('/categories/2').expect(200);
    expect(one.body.name).toBe('Drinks');
  });

  it('POST with a bad body: 400 in our error shape', async () => {
    const res = await api().post('/categories').send({ name: '' }).expect(400);
    expect(res.body).toEqual({
      statusCode: 400,
      message: 'Name is required',
      fields: { name: 'Name is required' },
    });
    await api()
      .post('/categories')
      .send({ name: 'Rice', createdAt: '2026-12-01' })
      .expect(400);
  });

  it('POST or PATCH with a name already used: 409', async () => {
    await api().post('/categories').send({ name: 'Drinks' });
    await api().post('/categories').send({ name: 'Snacks' });
    const res = await api()
      .post('/categories')
      .send({ name: 'drinks' })
      .expect(409);
    expect(res.body).toEqual({
      statusCode: 409,
      message: 'This name is already used',
      fields: { name: 'This name is already used' },
    });
    await api().patch('/categories/2').send({ name: 'DRINKS' }).expect(409);
  });

  it('PATCH changes only the fields sent: 200', async () => {
    await api()
      .post('/categories')
      .send({ name: 'Drinks', description: 'Cold' });
    const res = await api()
      .patch('/categories/1')
      .send({ name: 'Cold drinks' })
      .expect(200);
    expect(res.body).toMatchObject({
      name: 'Cold drinks',
      description: 'Cold',
    });
  });

  it('DELETE answers 204 with no body, then the category is gone', async () => {
    await api().post('/categories').send({ name: 'Drinks' });
    const res = await api().delete('/categories/1').expect(204);
    expect(res.text).toBe('');
    await api().get('/categories/1').expect(404);
  });

  it('DELETE a category that products use: 409', async () => {
    await api().post('/categories').send({ name: 'Drinks' });
    await prisma.product.create({
      data: {
        sku: 'DRK-0001',
        name: 'Water',
        categoryId: 1,
        unit: 'CASE',
        costPrice: 1,
        reorderLevel: 5,
        targetLevel: 10,
      },
    });
    const res = await api().delete('/categories/1').expect(409);
    expect(res.body).toEqual({
      statusCode: 409,
      message: 'Move or delete its products first',
    });
    await api().get('/categories/1').expect(200);
  });

  it('PATCH can keep its own name in another case; ids are not reused', async () => {
    await api().post('/categories').send({ name: 'Drinks' });
    await api().patch('/categories/1').send({ name: 'DRINKS' }).expect(200);
    await api().delete('/categories/1').expect(204);
    const res = await api().post('/categories').send({ name: 'Snacks' });
    expect(res.body.id).toBe(2);
  });

  it('a missing id: 404 "Not found" for GET, PATCH and DELETE', async () => {
    const res = await api().get('/categories/99').expect(404);
    expect(res.body).toEqual({ statusCode: 404, message: 'Not found' });
    await api().patch('/categories/99').send({ name: 'Rice' }).expect(404);
    await api().delete('/categories/99').expect(404);
  });

  it('an id that is not a whole number: 400', async () => {
    await api().get('/categories/abc').expect(400);
    await api().get('/categories/1.5').expect(400);
    await api().delete('/categories/abc').expect(400);
  });
});
