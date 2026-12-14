import { drizzle as drizzleNodePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { PGlite } from '@electric-sql/pglite';
import { Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as schema from './schema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

declare global {
  var _postgresPool: Pool | undefined;
  var _pgliteClient: PGlite | undefined;
  var _drizzleDb: NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema> | undefined;
  var _schemaInitialized: boolean | undefined;
}

const isHostedSql = Boolean(process.env['SQL_HOST']);

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const getDb = (): NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema> => {
  if (global._drizzleDb) {
    return global._drizzleDb;
  }

  if (isHostedSql) {
    const pool = createPool();
    global._drizzleDb = drizzleNodePg(pool, { schema });
    return global._drizzleDb;
  }

  if (!global._pgliteClient) {
    global._pgliteClient = new PGlite();
  }
  global._drizzleDb = drizzlePglite(global._pgliteClient, { schema });
  return global._drizzleDb;
};

export const initSchemaIfNeeded = async (): Promise<void> => {
  if (isHostedSql || global._schemaInitialized) {
    return;
  }

  if (!global._pgliteClient) {
    getDb();
  }

  const pglite = global._pgliteClient!;
  const migrationPaths = [
    path.resolve(__dirname, '../../drizzle/0000_jazzy_proudstar.sql'),
    path.resolve(process.cwd(), 'drizzle/0000_jazzy_proudstar.sql'),
  ];

  const migrationFile = migrationPaths.find((p) => fs.existsSync(p));
  if (migrationFile) {
    const sqlContent = fs.readFileSync(migrationFile, 'utf-8');
    const statements = sqlContent.split('--> statement-breakpoint');
    for (const statement of statements) {
      const trimmed = statement.trim();
      if (trimmed) {
        await pglite.query(trimmed);
      }
    }
  }

  global._schemaInitialized = true;
};

export const db = getDb();

