import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { config } from './config.js';

const databaseUrl = new URL(config.databaseUrl);
const usesSupabasePooler = databaseUrl.hostname.endsWith('.pooler.supabase.com');

if (usesSupabasePooler && !config.databaseCaCertPath) {
  throw new Error('Pour PostgreSQL Supabase, définissez DATABASE_CA_CERT_PATH avec le certificat CA du projet.');
}

let poolOptions = { connectionString: config.databaseUrl };
if (config.databaseCaCertPath) {
  const certificatePath = resolve(config.databaseCaCertPath);
  const ca = readFileSync(certificatePath, 'utf8');
  if (!ca.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error(`Le fichier indiqué par DATABASE_CA_CERT_PATH n’est pas un certificat PEM valide: ${certificatePath}`);
  }
  for (const parameter of [
    'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'sslpassword', 'sslnegotiation', 'uselibpqcompat'
  ]) {
    databaseUrl.searchParams.delete(parameter);
  }
  poolOptions = {
    connectionString: databaseUrl.toString(),
    ssl: { ca, rejectUnauthorized: true }
  };
}

export const pool = new pg.Pool(poolOptions);

pool.on('error', error => {
  console.error('Erreur inattendue du pool PostgreSQL:', error);
});
