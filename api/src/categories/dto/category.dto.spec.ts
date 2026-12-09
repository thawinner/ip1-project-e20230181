import { BadRequestException } from '@nestjs/common';
import { createValidationPipe } from '../../common/validation.pipe.js';
import { CreateCategoryDto } from './create-category.dto.js';
import { UpdateCategoryDto } from './update-category.dto.js';

const pipe = createValidationPipe();

// Runs a body through the same pipe as the app: the checked DTO, or the { message, fields } it refuses with
async function check(
  metatype: typeof CreateCategoryDto | typeof UpdateCategoryDto,
  body: unknown,
) {
  try {
    return await pipe.transform(body, { type: 'body', metatype });
  } catch (e) {
    if (e instanceof BadRequestException) return e.getResponse();
    throw e;
  }
}

describe('CreateCategoryDto', () => {
  it('accepts a name and trims the text', async () => {
    const dto = await check(CreateCategoryDto, {
      name: '  Drinks ',
      description: ' Cold ',
    });
    expect(dto).toBeInstanceOf(CreateCategoryDto);
    expect(dto).toEqual({ name: 'Drinks', description: 'Cold' });
  });

  it('accepts a missing description', async () => {
    expect(await check(CreateCategoryDto, { name: 'Drinks' })).toEqual({
      name: 'Drinks',
    });
  });

  it.each([{}, { name: '' }, { name: '   ' }, { name: null }, { name: 5 }])(
    'needs a name: %j',
    async (body) => {
      expect(await check(CreateCategoryDto, body)).toEqual({
        message: 'Name is required',
        fields: { name: 'Name is required' },
      });
    },
  );

  it('limits the name to 50 and the description to 200 characters', async () => {
    expect(
      await check(CreateCategoryDto, {
        name: 'x'.repeat(51),
        description: 'y'.repeat(201),
      }),
    ).toEqual({
      message: 'Name can have at most 50 characters',
      fields: {
        name: 'Name can have at most 50 characters',
        description: 'Description can have at most 200 characters',
      },
    });
    expect(
      await check(CreateCategoryDto, {
        name: 'x'.repeat(50),
        description: 'y'.repeat(200),
      }),
    ).toBeInstanceOf(CreateCategoryDto);
  });

  it('refuses fields that are not in the contract', async () => {
    expect(await check(CreateCategoryDto, { name: 'Drinks', id: 9 })).toEqual({
      message: 'property id should not exist',
      fields: { id: 'property id should not exist' },
    });
  });
});

describe('UpdateCategoryDto', () => {
  it('accepts an empty body or one field', async () => {
    expect(await check(UpdateCategoryDto, {})).toEqual({});
    expect(await check(UpdateCategoryDto, { description: '' })).toEqual({
      description: '',
    });
  });

  it.each([{ name: '' }, { name: null }])(
    'still checks a name that is sent: %j',
    async (body) => {
      expect(await check(UpdateCategoryDto, body)).toEqual({
        message: 'Name is required',
        fields: { name: 'Name is required' },
      });
    },
  );
});
