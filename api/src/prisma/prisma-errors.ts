import { Prisma } from '../generated/prisma/client.js';

// P2002 = a unique rule refused it, P2003 = rows still point to it, P2025 = the row does not exist
export function isPrismaError(
  error: unknown,
  code: 'P2002' | 'P2003' | 'P2025',
) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}
