import { ValidateBy, type ValidationOptions } from 'class-validator';

interface ProductLevels {
  supplierIds?: number[];
  reorderLevel?: number;
}

const productOf = (args?: { object: object }) =>
  (args?.object ?? {}) as ProductLevels;

// The preferred supplier is one of supplierIds; it is null (or left out) only when the list is empty
export const IsPreferredSupplier = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isPreferredSupplier',
      validator: {
        validate: (value: unknown, args) => {
          const ids = productOf(args).supplierIds ?? [];
          if (!ids.length) return value === null || value === undefined;
          return typeof value === 'number' && ids.includes(value);
        },
      },
    },
    options,
  );

// targetLevel must be higher than reorderLevel (checked only when both are numbers)
export const IsAboveReorderLevel = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isAboveReorderLevel',
      validator: {
        validate: (value: unknown, args) => {
          const reorder = productOf(args).reorderLevel;
          if (typeof reorder !== 'number' || typeof value !== 'number') {
            return true;
          }
          return value > reorder;
        },
      },
    },
    options,
  );

// Money: at most 2 decimal places (9.6 and 9.65 pass, 9.655 does not)
export const HasAtMostTwoDecimals = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'hasAtMostTwoDecimals',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'number' &&
          Math.abs(value * 100 - Math.round(value * 100)) < 1e-9,
      },
    },
    options,
  );
