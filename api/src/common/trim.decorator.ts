import { Transform } from 'class-transformer';

// The contract trims text before it is checked, so "  " counts as empty
export const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
