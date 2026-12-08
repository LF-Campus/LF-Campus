import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../lib/db.js';

const migrationDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const client = await pool.connect();

try {
  await client.query('SELECT pg_advisory_lock(72618431)');
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const applied = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map(row => row.name));
  const files = (await readdir(migrationDir)).filter(name => name.endsWith('.sql')).sort();

  for (const name of files) {
    if (applied.has(name)) continue;
    const sql = await readFile(join(migrationDir, name), 'utf8');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name]);
      await client.query('COMMIT');
      console.log(`Migration appliquée: ${name}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }
} finally {
  await client.query('SELECT pg_advisory_unlock(72618431)');
  client.release();
  await pool.end();
}
