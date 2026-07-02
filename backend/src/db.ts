import { PrismaClient } from '@prisma/client';

declare global {
  var labelOpsPrisma: PrismaClient | undefined;
}

export const prisma: PrismaClient = globalThis.labelOpsPrisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalThis.labelOpsPrisma = prisma;
}
