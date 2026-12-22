import { Transform } from 'class-transformer';

// The contract trims text before it is checked, so "  " counts as empty
export const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

// Phone numbers are saved without spaces: "012 345 678" becomes "012345678"
export const RemoveSpaces = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/\s/g, '') : value,
  );
