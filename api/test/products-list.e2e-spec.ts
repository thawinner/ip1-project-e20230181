import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { startTestApp } from './test-app.js';

// 2 categories, 2 suppliers and 5 products (one archived), set straight in the test database
describe('Product list (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const api = () => request(app.getHttpServer());
  const skus = (body: { items: { sku: string }[] }) =>
    body.items.map((p) => p.sku);

  beforeEach(async () => {
    ({ app, prisma } = await startTestApp());
    await prisma.category.createMany({
      data: [{ name: 'Drinks' }, { name: 'Snacks' }],
    });
    await prisma.supplier.createMany({
      data: [{ name: 'Lucky' }, { name: 'Smile' }],
    });
    const base = { unit: 'CASE' as const, reorderLevel: 10, targetLevel: 40 };
    await prisma.product.createMany({
      data: [
        {
          ...base,
          sku: 'DRK-0001',
          name: 'Water',
          categoryId: 1,
          costPrice: 4,
          quantity: 30,
        }, // value 120
        {
          ...base,
          sku: 'DRK-0002',
          name: 'Cola',
          categoryId: 1,
          costPrice: 9.6,
          quantity: 5,
        }, // low, value 48
        {
          ...base,
          sku: 'SNK-0001',
          name: 'Chips',
          categoryId: 2,
          costPrice: 2,
          quantity: 0,
        }, // out (and low)
        {
          ...base,
          sku: 'SNK-0002',
          name: 'Nuts',
          categoryId: 2,
          costPrice: 50,
          quantity: 20,
        }, // value 1000
        {
          ...base,
          sku: 'SNK-0003',
          name: 'Old crackers',
          categoryId: 2,
          costPrice: 1,
          quantity: 0,
          isActive: false,
        },
      ],
    });
    await prisma.productSupplier.createMany({
      data: [
        { productId: 1, supplierId: 1, isPreferred: true },
        { productId: 2, supplierId: 1, isPreferred: false },
        { productId: 2, supplierId: 2, isPreferred: true },
      ],
    });
  });

  afterEach(async () => {
    await app.close();
  });

  it('answers a page of active products sorted by name, with the total', async () => {
    const res = await api().get('/products').expect(200);
    expect(res.body).toMatchObject({ total: 4, page: 1, perPage: 10 });
    expect(skus(res.body)).toEqual([
      'SNK-0001',
      'DRK-0002',
      'SNK-0002',
      'DRK-0001',
    ]);
  });

  it('pages: perPage 2, page 2; above 50 is cut to 50', async () => {
    const res = await api().get('/products?perPage=2&page=2').expect(200);
    expect(res.body).toMatchObject({ total: 4, page: 2, perPage: 2 });
    expect(skus(res.body)).toEqual(['SNK-0002', 'DRK-0001']);
    const big = await api().get('/products?perPage=500').expect(200);
    expect(big.body.perPage).toBe(50);
  });

  it('filters combine: search, category, supplier, status', async () => {
    const search = await api().get('/products?search=snk').expect(200);
    expect(skus(search.body)).toEqual(['SNK-0001', 'SNK-0002']);
    const byName = await api().get('/products?search=WAT').expect(200);
    expect(skus(byName.body)).toEqual(['DRK-0001']);
    const drinks = await api()
      .get('/products?categoryId=1&supplierId=2')
      .expect(200);
    expect(skus(drinks.body)).toEqual(['DRK-0002']);
    const archived = await api().get('/products?status=archived').expect(200);
    expect(skus(archived.body)).toEqual(['SNK-0003']);
    const all = await api().get('/products?status=all').expect(200);
    expect(all.body.total).toBe(5);
  });

  it('stock: low, out, or either', async () => {
    const low = await api().get('/products?stock=low').expect(200);
    expect(skus(low.body)).toEqual(['SNK-0001', 'DRK-0002']);
    const out = await api().get('/products?stock=out&status=all').expect(200);
    expect(skus(out.body)).toEqual(['SNK-0001', 'SNK-0003']);
    const either = await api()
      .get('/products?stock=low,out&status=all')
      .expect(200);
    expect(either.body.total).toBe(3);
  });

  it('sorts by quantity, cost and value, both ways', async () => {
    const qty = await api().get('/products?sort=quantity&dir=desc').expect(200);
    expect(skus(qty.body)).toEqual([
      'DRK-0001',
      'SNK-0002',
      'DRK-0002',
      'SNK-0001',
    ]);
    const cost = await api().get('/products?sort=cost').expect(200);
    expect(skus(cost.body)).toEqual([
      'SNK-0001',
      'DRK-0001',
      'DRK-0002',
      'SNK-0002',
    ]);
    const value = await api()
      .get('/products?sort=value&dir=desc&perPage=3')
      .expect(200);
    expect(skus(value.body)).toEqual(['SNK-0002', 'DRK-0001', 'DRK-0002']);
    expect(value.body.total).toBe(4);
  });

  it.each([
    'page=0',
    'perPage=abc',
    'sort=price',
    'dir=up',
    'stock=empty',
    'status=old',
    'categoryId=x',
    '_sort=name',
  ])('a bad query value: 400 (%s)', async (query) => {
    const res = await api().get(`/products?${query}`).expect(400);
    expect(typeof res.body.message).toBe('string');
  });

  it('GET /products/options answers every product, no money, sorted by name', async () => {
    const res = await api().get('/products/options').expect(200);
    expect(res.body).toHaveLength(5);
    expect(res.body[1]).toEqual({
      id: 2,
      sku: 'DRK-0002',
      name: 'Cola',
      unit: 'CASE',
      categoryId: 1,
      supplierIds: [1, 2],
      preferredSupplierId: 2,
      quantity: 5,
      reorderLevel: 10,
      isActive: true,
    });
  });
});
