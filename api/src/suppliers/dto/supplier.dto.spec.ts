import { BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation.pipe.js';
import { CreateSupplierDto } from './create-supplier.dto.js';
import { UpdateSupplierDto } from './update-supplier.dto.js';

const pipe = createValidationPipe();

async function check(
  metatype: typeof CreateSupplierDto | typeof UpdateSupplierDto,
  body: unknown,
) {
  try {
    return await pipe.transform(body, { type: 'body', metatype });
  } catch (e) {
    if (e instanceof BadRequestException) return e.getResponse();
    throw e;
  }
}

describe('CreateSupplierDto', () => {
  it('accepts a full supplier, trims text and removes spaces in the phone', async () => {
    expect(
      await check(CreateSupplierDto, {
        name: ' Lucky ',
        phone: '012 345 678',
        email: ' sales@lucky.com.kh ',
        address: ' St. 271 ',
      }),
    ).toEqual({
      name: 'Lucky',
      phone: '012345678',
      email: 'sales@lucky.com.kh',
      address: 'St. 271',
    });
  });

  it('accepts only a name, or empty optional fields', async () => {
    expect(await check(CreateSupplierDto, { name: 'Lucky' })).toEqual({
      name: 'Lucky',
    });
    expect(
      await check(CreateSupplierDto, { name: 'Lucky', phone: '', email: '' }),
    ).toEqual({ name: 'Lucky', phone: '', email: '' });
  });

  it.each(['12345678', '01234567', '01234567890', '0abc45678'])(
    'refuses the phone %s',
    async (phone) => {
      expect(await check(CreateSupplierDto, { name: 'Lucky', phone })).toEqual({
        message: 'Phone must be 9 or 10 digits and start with 0',
        fields: { phone: 'Phone must be 9 or 10 digits and start with 0' },
      });
    },
  );

  it('accepts 9 and 10 digit phones', async () => {
    for (const phone of ['012345678', '0123456789']) {
      expect(await check(CreateSupplierDto, { name: 'L', phone })).toEqual({
        name: 'L',
        phone,
      });
    }
  });

  it('checks the email, the lengths and the name', async () => {
    expect(
      await check(CreateSupplierDto, { name: 'Lucky', email: 'lucky' }),
    ).toEqual({
      message: 'Email is not valid',
      fields: { email: 'Email is not valid' },
    });
    const long = await check(CreateSupplierDto, {
      name: 'x'.repeat(81),
      email: `${'a'.repeat(60)}@${'b'.repeat(40)}.com`,
      address: 'y'.repeat(201),
    });
    expect(long).toEqual({
      message: 'Name can have at most 80 characters',
      fields: {
        name: 'Name can have at most 80 characters',
        email: 'Email can have at most 100 characters',
        address: 'Address can have at most 200 characters',
      },
    });
    expect(await check(CreateSupplierDto, { name: ' ' })).toEqual({
      message: 'Name is required',
      fields: { name: 'Name is required' },
    });
  });
});

describe('UpdateSupplierDto', () => {
  it('accepts one field, and still checks what is sent', async () => {
    expect(await check(UpdateSupplierDto, { phone: '023888111' })).toEqual({
      phone: '023888111',
    });
    expect(await check(UpdateSupplierDto, { name: null })).toEqual({
      message: 'Name is required',
      fields: { name: 'Name is required' },
    });
  });
});
