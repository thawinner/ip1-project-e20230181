import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { startTestApp } from './test-app.js';

// Each test starts with empty tables (test/test-app.ts)
describe('Suppliers (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const api = () => request(app.getHttpServer());

  beforeEach(async () => {
    ({ app, prisma } = await startTestApp());
  });

  afterEach(async () => {
    await app.close();
  });

  const addProduct = () =>
    prisma.category.create({ data: { name: 'Drinks' } }).then((c) =>
      prisma.product.create({
        data: {
          sku: 'DRK-0001',
          name: 'Water',
          categoryId: c.id,
          unit: 'CASE',
          costPrice: 1,
          reorderLevel: 5,
          targetLevel: 10,
        },
      }),
    );

  it('POST creates a supplier: 201, empty optional text is ""', async () => {
    const res = await api()
      .post('/suppliers')
      .send({ name: 'Lucky', phone: '012 345 678' })
      .expect(201);
    expect(res.body).toMatchObject({
      id: 1,
      name: 'Lucky',
      phone: '012345678',
      email: '',
      address: '',
    });
  });

  it('GET lists them sorted by name, GET :id answers one or 404', async () => {
    await api().post('/suppliers').send({ name: 'Smile' });
    await api().post('/suppliers').send({ name: 'Lucky' });
    const list = await api().get('/suppliers').expect(200);
    expect(list.body.map((s: { name: string }) => s.name)).toEqual([
      'Lucky',
      'Smile',
    ]);
    await api().get('/suppliers/2').expect(200);
    await api().get('/suppliers/9').expect(404);
    await api().get('/suppliers/abc').expect(400);
  });

  it('a bad body: 400 with a message under each field', async () => {
    const res = await api()
      .post('/suppliers')
      .send({ name: 'Lucky', phone: '123', email: 'lucky' })
      .expect(400);
    expect(res.body.fields).toEqual({
      phone: 'Phone must be 9 or 10 digits and start with 0',
      email: 'Email is not valid',
    });
  });

  it('a name already used, ignoring case: 409', async () => {
    await api().post('/suppliers').send({ name: 'Lucky' });
    await api().post('/suppliers').send({ name: 'Smile' });
    await api().post('/suppliers').send({ name: 'LUCKY' }).expect(409);
    const res = await api()
      .patch('/suppliers/2')
      .send({ name: 'lucky' })
      .expect(409);
    expect(res.body.message).toBe('This name is already used');
  });

  it('PATCH changes only the fields sent; null clears a text', async () => {
    await api()
      .post('/suppliers')
      .send({ name: 'Lucky', email: 'a@lucky.com', address: 'St. 1' });
    const res = await api()
      .patch('/suppliers/1')
      .send({ email: null, phone: '023888111' })
      .expect(200);
    expect(res.body).toMatchObject({
      name: 'Lucky',
      phone: '023888111',
      email: '',
      address: 'St. 1',
    });
  });

  it('DELETE: 204, or 409 while a product uses the supplier', async () => {
    await api().post('/suppliers').send({ name: 'Lucky' });
    await api().post('/suppliers').send({ name: 'Smile' });
    const product = await addProduct();
    await prisma.productSupplier.create({
      data: { productId: product.id, supplierId: 1, isPreferred: true },
    });
    const res = await api().delete('/suppliers/1').expect(409);
    expect(res.body).toEqual({
      statusCode: 409,
      message: 'Move or delete its products first',
    });
    await api().delete('/suppliers/2').expect(204);
    await api().delete('/suppliers/2').expect(404);
  });

  it('DELETE: 409 while a delivery or a write-off uses the supplier', async () => {
    await api().post('/suppliers').send({ name: 'Lucky' });
    await api().post('/suppliers').send({ name: 'Smile' });
    const product = await addProduct();
    const user = await prisma.user.create({
      data: {
        fullName: 'Dara',
        username: 'dara',
        phone: '012345678',
        passwordHash: 'x',
      },
    });
    await prisma.delivery.create({
      data: { supplierId: 1, receivedById: user.id },
    });
    await prisma.writeOff.create({
      data: {
        productId: product.id,
        reason: 'RETURN_TO_SUPPLIER',
        quantity: 1,
        note: 'Broken',
        supplierId: 2,
        requestedById: user.id,
      },
    });
    await api().delete('/suppliers/1').expect(409);
    await api().delete('/suppliers/2').expect(409);
  });
});
