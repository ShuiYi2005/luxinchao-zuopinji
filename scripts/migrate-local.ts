import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentFile = fileURLToPath(import.meta.url);
const projectRoot = path.resolve(path.dirname(currentFile), '..');
const backendDir = path.join(projectRoot, 'backend');
const backendRequire = createRequire(path.join(backendDir, 'package.json'));

const dotenv = backendRequire('dotenv');
dotenv.config({ path: path.join(backendDir, '.env') });

const { PrismaClient } = backendRequire('@prisma/client');
const prisma = new PrismaClient();

const migrationsDir = path.join(backendDir, 'prisma', 'migrations');

function splitSqlStatements(sql: string): string[] {
  const withoutLineComments = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  return withoutLineComments
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

async function ensureMigrationTable() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "checksum" TEXT NOT NULL,
      "finished_at" DATETIME,
      "migration_name" TEXT NOT NULL,
      "logs" TEXT,
      "rolled_back_at" DATETIME,
      "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
      "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0
    );
  `);
}

async function getAppliedMigrations(): Promise<Set<string>> {
  const rows = await prisma.$queryRawUnsafe<Array<{ migration_name: string }>>(
    'SELECT "migration_name" FROM "_prisma_migrations" WHERE "rolled_back_at" IS NULL',
  );
  return new Set(rows.map((row) => row.migration_name));
}

async function applyMigration(migrationName: string, migrationSql: string) {
  const statements = splitSqlStatements(migrationSql);
  const checksum = createHash('sha256').update(migrationSql).digest('hex');
  const id = randomUUID();

  await prisma.$transaction(async (tx: typeof prisma) => {
    for (const statement of statements) {
      await tx.$executeRawUnsafe(statement);
    }

    await tx.$executeRawUnsafe(
      `INSERT INTO "_prisma_migrations"
        ("id", "checksum", "finished_at", "migration_name", "logs", "rolled_back_at", "started_at", "applied_steps_count")
       VALUES (?, ?, CURRENT_TIMESTAMP, ?, NULL, NULL, CURRENT_TIMESTAMP, ?)`,
      id,
      checksum,
      migrationName,
      statements.length,
    );
  });

  console.log(`Applied migration fallback: ${migrationName}`);
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set.');
  }

  await ensureMigrationTable();
  const appliedMigrations = await getAppliedMigrations();
  const migrationNames = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const migrationName of migrationNames) {
    if (appliedMigrations.has(migrationName)) {
      console.log(`Migration already applied: ${migrationName}`);
      continue;
    }

    const migrationPath = path.join(migrationsDir, migrationName, 'migration.sql');
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');
    await applyMigration(migrationName, migrationSql);
  }
}

main()
  .catch((error) => {
    console.error('Local migration fallback failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
