import { BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation.pipe.js';
import { CreateDeliveryDto } from './create-delivery.dto.js';
import { DeliveryLineDto } from './delivery-line.dto.js';
import { DeliveryQueryDto } from './delivery-query.dto.js';

const pipe = createValidationPipe();

async function check(
  metatype:
    typeof CreateDeliveryDto | typeof DeliveryLineDto | typeof DeliveryQueryDto,
  value: unknown,
  type: 'body' | 'query' = 'body',
) {
  try {
    return await pipe.transform(value, { type, metatype });
  } catch (e) {
    if (e instanceof BadRequestException) return e.getResponse();
    throw e;
  }
}

const valid = {
  supplierId: 1,
  invoiceNo: ' PPB-10231 ',
  lines: [
    { productId: 1, quantity: 24 },
    { productId: 2, quantity: 6 },
  ],
};

const fields = async (change: object) =>
  (
    (await check(CreateDeliveryDto, { ...valid, ...change })) as {
      fields?: Record<string, string>;
    }
  ).fields;

describe('CreateDeliveryDto', () => {
  it('accepts a delivery, trims the invoice and makes each line a DeliveryLineDto', async () => {
    const dto = (await check(CreateDeliveryDto, valid)) as CreateDeliveryDto;
    expect(dto.invoiceNo).toBe('PPB-10231');
    expect(dto.lines[0]).toBeInstanceOf(DeliveryLineDto);
  });

  it('accepts a delivery without an invoice number', async () => {
    const { invoiceNo: _invoice, ...rest } = valid;
    expect(await check(CreateDeliveryDto, rest)).toBeInstanceOf(
      CreateDeliveryDto,
    );
  });

  it.each([
    [
      { supplierId: undefined },
      'supplierId',
      'Choose the supplier who delivered',
    ],
    [
      { invoiceNo: 'x'.repeat(31) },
      'invoiceNo',
      'Invoice number can have at most 30 characters',
    ],
    [{ lines: [] }, 'lines', 'Add at least one product'],
    [{ lines: undefined }, 'lines', 'Add at least one product'],
    [
      {
        lines: [
          { productId: 1, quantity: 1 },
          { productId: 1, quantity: 2 },
        ],
      },
      'lines',
      'A product can be on a delivery only once',
    ],
    [
      {
        lines: Array.from({ length: 51 }, (_, i) => ({
          productId: i + 1,
          quantity: 1,
        })),
      },
      'lines',
      'A delivery can have at most 50 products',
    ],
    [
      {
        lines: [
          { productId: 1, quantity: 1 },
          { productId: 2, quantity: 0 },
        ],
      },
      'lines.1.quantity',
      'Quantity must be a whole number from 1 to 10,000',
    ],
    [
      { lines: [{ productId: 1, quantity: 10_001 }] },
      'lines.0.quantity',
      'Quantity must be a whole number from 1 to 10,000',
    ],
    [{ lines: [{ quantity: 1 }] }, 'lines.0.productId', 'Choose a product'],
  ])('%j -> %s', async (change, field, message) => {
    expect((await fields(change))?.[field]).toBe(message);
  });

  it('refuses fields the server sets, also inside a line', async () => {
    expect(
      await fields({
        receivedById: 1,
        lines: [{ productId: 1, quantity: 1, unitCost: 2 }],
      }),
    ).toEqual({
      receivedById: 'property receivedById should not exist',
      'lines.0.unitCost': 'property unitCost should not exist',
    });
  });
});

describe('DeliveryQueryDto', () => {
  it('turns the text of the query into numbers, with the page defaults', async () => {
    expect(
      await check(
        DeliveryQueryDto,
        { supplierId: '2', since: '2026-11-24' },
        'query',
      ),
    ).toEqual({ supplierId: 2, since: '2026-11-24', page: 1, perPage: 10 });
  });

  it.each(['2026-11', '24-11-2026', '2026-02-31', '2026-11-24T08:00:00'])(
    'refuses since=%s',
    async (since) => {
      expect(await check(DeliveryQueryDto, { since }, 'query')).toMatchObject({
        message: 'since must be a date like 2026-11-24',
      });
    },
  );
});
