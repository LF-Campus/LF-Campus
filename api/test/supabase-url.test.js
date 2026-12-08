import test from 'node:test';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import {
  createSupabaseDatabaseUrl,
  hasSupabasePasswordPlaceholder
} from '../lib/supabase-url.js';

const uriTemplate =
  'postgresql://postgres.projectref:[YOUR-PASSWORD]@aws-0-region.pooler.supabase.com:5432/postgres';
const databasePasswordTemplate =
  'postgresql://postgres.projectref:[YOUR-DATABASE-PASSWORD]@aws-0-region.pooler.supabase.com:5432/postgres';

test('encodes special characters in the database password and enforces TLS', () => {
  const uri = createSupabaseDatabaseUrl(uriTemplate, 'long@pass:#/word%');
  const parsed = new URL(uri);
  assert.equal(decodeURIComponent(parsed.password), 'long@pass:#/word%');
  assert.equal(parsed.searchParams.get('sslmode'), 'require');
  assert.equal(dotenv.parse(`DATABASE_URL=${uri}`).DATABASE_URL, uri);
});

test('preserves an existing secure SSL mode', () => {
  const template = `${uriTemplate}?sslmode=verify-full`;
  const uri = createSupabaseDatabaseUrl(template, 'longsafecredential123');
  assert.equal(new URL(uri).searchParams.get('sslmode'), 'verify-full');
});

test('accepts both Supabase password placeholder formats', () => {
  assert.equal(hasSupabasePasswordPlaceholder(uriTemplate), true);
  assert.equal(hasSupabasePasswordPlaceholder(databasePasswordTemplate), true);
  assert.equal(
    decodeURIComponent(new URL(createSupabaseDatabaseUrl(databasePasswordTemplate, 'longsafecredential123')).password),
    'longsafecredential123'
  );
});

test('rejects direct connections and empty placeholder passwords', () => {
  assert.throws(
    () => createSupabaseDatabaseUrl(uriTemplate.replace('.pooler.supabase.com', '.supabase.co'), 'longsafecredential123'),
    /Session pooler/
  );
  assert.throws(
    () => createSupabaseDatabaseUrl(uriTemplate, ''),
    /mot de passe/
  );
});

test('accepts a complete URI while keeping its password out of output', () => {
  const source = uriTemplate.replace('[YOUR-PASSWORD]', 'encoded%40password');
  const uri = createSupabaseDatabaseUrl(source);
  const parsed = new URL(uri);
  assert.equal(decodeURIComponent(parsed.password), 'encoded@password');
  assert.equal(parsed.searchParams.get('sslmode'), 'require');
});
