import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach } from 'vitest';

process.env.NODE_ENV = 'test';

const currentFile = fileURLToPath(import.meta.url);
const backendRoot = path.resolve(path.dirname(currentFile), '..');
const dataDir = path.join(backendRoot, 'data');
const testDbPath = path.join(dataDir, 'test.db');
const databasePath = process.platform === 'win32' ? testDbPath : testDbPath.replace(/\\/g, '/');
const migrationPath = path.join(backendRoot, 'prisma', 'migrations', '20260629000000_init', 'migration.sql');

process.env.DATABASE_URL = `file:${databasePath}`;

let prismaClient: Awaited<typeof import('../src/db.js')>['prisma'];

async function createTestSchema(): Promise<void> {
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const statements = migrationSql
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);

  await prismaClient.$executeRawUnsafe('PRAGMA foreign_keys = ON');
  for (const statement of statements) {
    await prismaClient.$executeRawUnsafe(statement);
  }
}

beforeAll(async (): Promise<void> => {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.rmSync(testDbPath, { force: true });

  const dbModule = await import('../src/db.js');
  prismaClient = dbModule.prisma;
  await createTestSchema();
});

beforeEach(async (): Promise<void> => {
  await prismaClient.review.deleteMany();
  await prismaClient.annotation.deleteMany();
  await prismaClient.task.deleteMany();
  await prismaClient.dataset.deleteMany();
});

afterAll(async (): Promise<void> => {
  await prismaClient?.$disconnect();
});
