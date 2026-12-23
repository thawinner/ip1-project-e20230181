import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

// One message per field; a field inside a list gets a path like "lines.0.quantity"
export function toBadRequest(errors: ValidationError[]) {
  const fields: Record<string, string> = {};
  const collect = (list: ValidationError[], prefix: string) => {
    for (const error of list) {
      const path = prefix + error.property;
      const first = Object.values(error.constraints ?? {})[0];
      if (first) fields[path] = first;
      collect(error.children ?? [], `${path}.`);
    }
  };
  collect(errors, '');
  return new BadRequestException({ message: Object.values(fields)[0], fields });
}
