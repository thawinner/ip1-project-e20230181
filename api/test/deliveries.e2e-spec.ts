import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { startTestApp } from './test-app.js';

// A manager, 2 suppliers and 3 products: Water (supplier 1, 10 in stock), Cola (no supplier), Chips (archived)
describe('Deliveries (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const api = () => request(app.getHttpServer());
  const quantity = async (id: number) =>
    (await prisma.product.findUniqueOrThrow({ where: { id } })).quantity;

  beforeEach(async () => {
    ({ app, prisma } = await startTestApp());
    await prisma.user.create({
      data: {
        fullName: 'Dara Chan',
        username: 'dara',
        phone: '012345678',
        passwordHash: 'x',
        role: 'MANAGER',
      },
    });
    await prisma.supplier.createMany({
      data: [{ name: 'Lucky' }, { name: 'Smile' }],
    });
    await prisma.category.create({ data: { name: 'Drinks' } });
    const base = {
      categoryId: 1,
      unit: 'CASE' as const,
      reorderLevel: 5,
      targetLevel: 40,
    };
    await prisma.product.createMany({
      data: [
        {
          ...base,
          sku: 'DRK-0001',
          name: 'Water',
          costPrice: 4.8,
          quantity: 10,
        },
        { ...base, sku: 'DRK-0002', name: 'Cola', costPrice: 9.6 },
        {
          ...base,
          sku: 'DRK-0003',
          name: 'Chips',
          costPrice: 2,
          isActive: false,
        },
      ],
    });
    await prisma.productSupplier.create({
      data: { productId: 1, supplierId: 1, isPreferred: true },
    });
  });

  afterEach(async () => {
    await app.close();
  });

  const twoLines = {
    supplierId: 2,
    invoiceNo: 'SM-0042',
    lines: [
      { productId: 1, quantity: 24 },
      { productId: 2, quantity: 6 },
    ],
  };

  it('POST: 201, one PURCHASE movement per line, and the quantities go up', async () => {
    const res = await api().post('/deliveries').send(twoLines).expect(201);
    expect(res.body).toMatchObject({
      id: 1,
      supplierId: 2,
      invoiceNo: 'SM-0042',
      receivedById: 1,
    });
    expect(res.body.lines).toEqual([
      expect.objectContaining({
        productId: 1,
        userId: 1,
        type: 'IN',
        reason: 'PURCHASE',
        change: 24,
        quantityAfter: 34,
        unitCost: 4.8,
        deliveryId: 1,
      }),
      expect.objectContaining({ productId: 2, change: 6, quantityAfter: 6 }),
    ]);
    expect(await quantity(1)).toBe(34);
    expect(await quantity(2)).toBe(6);
  });

  it('the supplier joins each product list: preferred only if the list was empty', async () => {
    await api().post('/deliveries').send(twoLines).expect(201);
    const water = await api().get('/products/1');
    expect(water.body).toMatchObject({
      supplierIds: [1, 2],
      preferredSupplierId: 1,
    });
    const cola = await api().get('/products/2');
    expect(cola.body).toMatchObject({
      supplierIds: [2],
      preferredSupplierId: 2,
    });
  });

  it('one bad line: nothing is saved at all (one transaction)', async () => {
    const res = await api()
      .post('/deliveries')
      .send({
        ...twoLines,
        lines: [...twoLines.lines, { productId: 3, quantity: 1 }],
      })
      .expect(409);
    expect(res.body.message).toBe('This product is archived. Restore it first');
    expect(await prisma.delivery.count()).toBe(0);
    expect(await prisma.stockMovement.count()).toBe(0);
    expect(await quantity(1)).toBe(10);
    expect(await prisma.productSupplier.count()).toBe(1);
  });

  it('a missing supplier or product: 400 under the right field', async () => {
    const supplier = await api()
      .post('/deliveries')
      .send({ ...twoLines, supplierId: 9 })
      .expect(400);
    expect(supplier.body.fields).toEqual({
      supplierId: 'Choose the supplier who delivered',
    });
    const product = await api()
      .post('/deliveries')
      .send({
        ...twoLines,
        lines: [twoLines.lines[0], { productId: 9, quantity: 1 }],
      })
      .expect(400);
    expect(product.body.fields).toEqual({
      'lines.1.productId': 'Choose a product',
    });
    expect(await prisma.delivery.count()).toBe(0);
  });

  it('two deliveries at the same moment: no change is lost', async () => {
    const one = { supplierId: 1, lines: [{ productId: 1, quantity: 5 }] };
    await Promise.all([
      api().post('/deliveries').send(one).expect(201),
      api().post('/deliveries').send(one).expect(201),
    ]);
    expect(await quantity(1)).toBe(20);
    const after = await prisma.stockMovement.findMany({
      orderBy: { quantityAfter: 'asc' },
    });
    expect(after.map((m) => m.quantityAfter)).toEqual([15, 20]);
  });

  it('GET: newest first with lines, filters by supplier and since, 404 for a missing one', async () => {
    await api()
      .post('/deliveries')
      .send({ supplierId: 1, lines: [{ productId: 1, quantity: 1 }] });
    await api().post('/deliveries').send(twoLines);
    await prisma.delivery.update({
      where: { id: 1 },
      data: { receivedAt: new Date('2026-11-01T03:00:00Z') },
    });

    const all = await api().get('/deliveries').expect(200);
    expect(all.body).toMatchObject({ total: 2, page: 1, perPage: 10 });
    expect(all.body.items.map((d: { id: number }) => d.id)).toEqual([2, 1]);
    expect(all.body.items[0].lines).toHaveLength(2);

    const lucky = await api().get('/deliveries?supplierId=1').expect(200);
    expect(lucky.body.total).toBe(1);
    const since = await api().get('/deliveries?since=2026-11-02').expect(200);
    expect(since.body.items.map((d: { id: number }) => d.id)).toEqual([2]);

    const one = await api().get('/deliveries/2').expect(200);
    expect(one.body.lines).toHaveLength(2);
    await api().get('/deliveries/9').expect(404);
  });

  it('POST :id/lines adds a product the same day; then 400, 409 or 404', async () => {
    await api()
      .post('/deliveries')
      .send({ supplierId: 1, lines: [{ productId: 1, quantity: 2 }] });

    const line = await api()
      .post('/deliveries/1/lines')
      .send({ productId: 2, quantity: 3 })
      .expect(201);
    expect(line.body).toMatchObject({
      deliveryId: 1,
      productId: 2,
      quantityAfter: 3,
    });

    const twice = await api()
      .post('/deliveries/1/lines')
      .send({ productId: 2, quantity: 1 })
      .expect(400);
    expect(twice.body.fields).toEqual({
      productId: 'A product can be on a delivery only once',
    });

    await prisma.delivery.update({
      where: { id: 1 },
      data: { receivedAt: new Date(Date.now() - 2 * 24 * 3600_000) },
    });
    const closed = await api()
      .post('/deliveries/1/lines')
      .send({ productId: 2, quantity: 1 })
      .expect(409);
    expect(closed.body.message).toBe('This delivery can no longer be changed');

    await api()
      .post('/deliveries/9/lines')
      .send({ productId: 2, quantity: 1 })
      .expect(404);
  });
});
