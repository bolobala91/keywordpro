import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postgres, { type Sql } from 'postgres';
import { computeDatabaseSsl } from '@/lib/runtime-environment';

/**
 * Versioned migrations, applied in filename order inside one transaction.
 *
 * `0001_keyword_pro_compatibility_bridge` is the schema bridge: it renames a
 * private-preview database onto canonical Keyword Pro names, or creates a fresh
 * canonical schema. Later migrations are additive only.
 *
 * The ledger (`keyword_pro_schema_migrations`) records the checksum of every
 * applied file. A file that changes after it was applied is refused rather than
 * silently skipped, because "the schema on disk differs from the schema the
 * data was written against" is not something a run should paper over.
 */

const MIGRATIONS_DIRECTORY = fileURLToPath(
  new URL('./migrations/', import.meta.url),
);

const MIGRATION_FILE_PATTERN = /^\d{4}_[a-z0-9_]+\.sql$/;

export type DatabaseMigrationFile = {
  id: string;
  filename: string;
  sql: string;
  checksum: string;
};

export type DatabaseMigrationResult = {
  applied: boolean;
  checksum: string;
  id: string;
};

type MigrationOptions = {
  databaseUrl?: string;
  env?: Record<string, string | undefined>;
  sql?: Sql;
};

function checksumOf(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

export function listMigrationFiles(): DatabaseMigrationFile[] {
  return readdirSync(MIGRATIONS_DIRECTORY)
    .filter((filename) => MIGRATION_FILE_PATTERN.test(filename))
    .sort()
    .map((filename) => {
      const sql = readFileSync(`${MIGRATIONS_DIRECTORY}${filename}`, 'utf8');
      return {
        checksum: checksumOf(sql),
        filename,
        id: filename.replace(/\.sql$/, ''),
        sql,
      };
    });
}

function requiredDatabaseUrl(options: MigrationOptions): string {
  const value = options.databaseUrl ?? options.env?.DATABASE_URL;
  if (!value?.trim()) {
    throw new Error('DATABASE_URL is required to migrate Keyword Pro.');
  }
  return value;
}

export async function migrateDatabase(
  options: MigrationOptions = { env: process.env },
): Promise<DatabaseMigrationResult> {
  const migrations = listMigrationFiles();
  if (migrations.length === 0) {
    throw new Error('No Keyword Pro migrations were found.');
  }

  const ownClient = !options.sql;
  const env = options.env ?? process.env;
  const sql =
    options.sql ??
    postgres(requiredDatabaseUrl(options), {
      max: 1,
      onnotice: () => undefined,
      prepare: false,
      ssl: computeDatabaseSsl(env),
    });

  try {
    return await sql.begin(async (transaction) => {
      await transaction`select pg_advisory_xact_lock(hashtext('keyword-pro:migrations'))`;
      await transaction.unsafe(`
        CREATE TABLE IF NOT EXISTS public.keyword_pro_schema_migrations (
          id text PRIMARY KEY,
          checksum text NOT NULL,
          applied_at timestamp NOT NULL DEFAULT now()
        )
      `);

      const recorded = await transaction<Array<{ checksum: string; id: string }>>`
        select id, checksum from public.keyword_pro_schema_migrations
      `;
      const recordedById = new Map(
        recorded.map((row) => [row.id, row.checksum]),
      );

      let applied = false;
      let lastRun: DatabaseMigrationFile = migrations[0];

      for (const migration of migrations) {
        const previousChecksum = recordedById.get(migration.id);

        if (previousChecksum && previousChecksum !== migration.checksum) {
          throw new Error(
            `Migration ${migration.id} was modified after it was applied.`,
          );
        }

        if (previousChecksum) {
          lastRun = migration;
          continue;
        }

        await transaction.unsafe(migration.sql);
        await transaction`
          insert into public.keyword_pro_schema_migrations (id, checksum)
          values (${migration.id}, ${migration.checksum})
        `;
        applied = true;
        lastRun = migration;
      }

      return {
        applied,
        checksum: lastRun.checksum,
        id: lastRun.id,
      };
    });
  } finally {
    if (ownClient) {
      await sql.end({ timeout: 5 });
    }
  }
}
