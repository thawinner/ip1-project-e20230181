import { BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation.pipe.js';
import { CreateProductDto } from './create-product.dto.js';
import { UpdateProductDto } from './update-product.dto.js';

const pipe = createValidationPipe();

async function check(
  metatype: typeof CreateProductDto | typeof UpdateProductDto,
  body: unknown,
) {
  try {
    return await pipe.transform(body, { type: 'body', metatype });
  } catch (e) {
    if (e instanceof BadRequestException) return e.getResponse();
    throw e;
  }
}

const valid = {
  sku: 'DRK-0001',
  name: 'Water',
  categoryId: 1,
  supplierIds: [1, 2],
  preferredSupplierId: 2,
  unit: 'CASE',
  costPrice: 9.6,
  reorderLevel: 20,
  targetLevel: 60,
};

// The message under one field when the body is valid except for `change`
const fieldError = async (change: object) =>
  (
    (await check(CreateProductDto, { ...valid, ...change })) as {
      fields?: Record<string, string>;
    }
  ).fields;

describe('CreateProductDto', () => {
  it('accepts a full product and upper-cases the SKU', async () => {
    const dto = await check(CreateProductDto, { ...valid, sku: ' drk-0001 ' });
    expect(dto).toBeInstanceOf(CreateProductDto);
    expect(dto).toEqual({ ...valid, sku: 'DRK-0001' });
  });

  it('accepts a product with no supplier yet', async () => {
    const {
      supplierIds: _ids,
      preferredSupplierId: _preferred,
      ...rest
    } = valid;
    expect(await check(CreateProductDto, rest)).toBeInstanceOf(
      CreateProductDto,
    );
    expect(
      await check(CreateProductDto, {
        ...rest,
        supplierIds: [],
        preferredSupplierId: null,
      }),
    ).toBeInstanceOf(CreateProductDto);
  });

  it.each([
    [
      { sku: 'DRK-001' },
      'sku',
      'SKU must be 3 letters, a dash and 4 digits, like DRK-0001',
    ],
    [
      { sku: 'DR1-0001' },
      'sku',
      'SKU must be 3 letters, a dash and 4 digits, like DRK-0001',
    ],
    [{ name: ' ' }, 'name', 'Name is required'],
    [{ name: 'x'.repeat(101) }, 'name', 'Name can have at most 100 characters'],
    [{ categoryId: undefined }, 'categoryId', 'Choose a category'],
    [{ categoryId: '1' }, 'categoryId', 'Choose a category'],
    [
      { supplierIds: [1, 1], preferredSupplierId: 1 },
      'supplierIds',
      'Choose a supplier',
    ],
    [{ supplierIds: 'abc' }, 'supplierIds', 'Choose a supplier'],
    [
      { preferredSupplierId: 3 },
      'preferredSupplierId',
      'Choose a preferred supplier',
    ],
    [
      { preferredSupplierId: null },
      'preferredSupplierId',
      'Choose a preferred supplier',
    ],
    [
      { supplierIds: [], preferredSupplierId: 1 },
      'preferredSupplierId',
      'Choose a preferred supplier',
    ],
    [{ unit: 'CRATE' }, 'unit', 'Choose a storage unit'],
    [{ costPrice: -1 }, 'costPrice', 'Cost price must be 0 or more'],
    [{ costPrice: 'cheap' }, 'costPrice', 'Cost price must be 0 or more'],
    [
      { costPrice: 1.234 },
      'costPrice',
      'Cost price can have at most 2 decimal places',
    ],
    [{ costPrice: 100_000_000 }, 'costPrice', 'Cost price is too high'],
    [
      { reorderLevel: 1.5 },
      'reorderLevel',
      'Reorder level must be a whole number, 0 or more',
    ],
    [
      { reorderLevel: -1 },
      'reorderLevel',
      'Reorder level must be a whole number, 0 or more',
    ],
    [
      { reorderLevel: 10_001, targetLevel: 10_000 },
      'reorderLevel',
      'Reorder level can be at most 10,000',
    ],
    [
      { targetLevel: 0 },
      'targetLevel',
      'Target level must be a whole number, 1 or more',
    ],
    [
      { targetLevel: 10_001 },
      'targetLevel',
      'Target level can be at most 10,000',
    ],
    [
      { targetLevel: 20 },
      'targetLevel',
      'Target level must be higher than the reorder level',
    ],
  ])('%j -> %s: %s', async (change, field, message) => {
    expect((await fieldError(change))?.[field]).toBe(message);
  });

  it('refuses fields the server sets', async () => {
    expect(await fieldError({ quantity: 5, isActive: false })).toEqual({
      quantity: 'property quantity should not exist',
      isActive: 'property isActive should not exist',
    });
  });
});

describe('UpdateProductDto', () => {
  it('accepts one field', async () => {
    expect(await check(UpdateProductDto, { costPrice: 10 })).toEqual({
      costPrice: 10,
    });
  });

  it('still checks what is sent', async () => {
    expect(await check(UpdateProductDto, { name: null })).toEqual({
      message: 'Name is required',
      fields: { name: 'Name is required' },
    });
  });
});
