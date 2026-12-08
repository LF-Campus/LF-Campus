import { X509Certificate } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { promptLine, promptSecret } from '../lib/prompts.js';
import {
  createSupabaseDatabaseUrl,
  hasSupabasePasswordPlaceholder
} from '../lib/supabase-url.js';

const envPath = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.env');
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const env = await readFile(envPath, 'utf8').catch(error => {
  if (error.code === 'ENOENT') {
    throw new Error('Fichier .env introuvable. Copiez d’abord .env.example vers .env.');
  }
  throw error;
});

console.log('Dans Supabase, copiez Connect → Session pooler → URI.');
console.log('La saisie de l’URI est masquée ; ne la collez pas dans le chat.');
const template = await promptSecret('URI Session pooler complète : ');
const password = hasSupabasePasswordPlaceholder(template)
  ? await promptSecret('Mot de passe Database de Supabase (saisie masquée) : ')
  : '';
const databaseUrl = createSupabaseDatabaseUrl(template, password);
const requestedCertPath = await promptLine(
  'Chemin du certificat CA Supabase [api/certs/supabase-ca.crt] : '
);
const certPath = resolve(projectRoot, requestedCertPath || 'api/certs/supabase-ca.crt');
const certContents = await readFile(certPath, 'utf8').catch(error => {
  if (error.code === 'ENOENT') {
    throw new Error(`Certificat CA introuvable à l’emplacement indiqué: ${certPath}`);
  }
  throw error;
});
try {
  new X509Certificate(certContents);
} catch {
  throw new Error('Le fichier indiqué ne contient pas un certificat X.509 valide au format PEM.');
}
const relativeCertPath = relative(projectRoot, certPath).split(sep).join('/');
const storedCertPath = relativeCertPath.startsWith('..') || isAbsolute(relativeCertPath)
  ? certPath
  : relativeCertPath;
const lines = env.split(/\r?\n/);
const databaseUrlLines = [];
const certificatePathLines = [];
lines.forEach((line, index) => {
  if (/^\s*DATABASE_URL\s*=/.test(line)) databaseUrlLines.push(index);
  if (/^\s*DATABASE_CA_CERT_PATH\s*=/.test(line)) certificatePathLines.push(index);
});

if (databaseUrlLines.length !== 1 || certificatePathLines.length > 1) {
  throw new Error('Le fichier .env doit contenir exactement une ligne DATABASE_URL=.');
}
lines[databaseUrlLines[0]] = `DATABASE_URL=${databaseUrl}`;
if (certificatePathLines.length === 1) {
  lines[certificatePathLines[0]] = `DATABASE_CA_CERT_PATH=${storedCertPath}`;
} else {
  lines.push(`DATABASE_CA_CERT_PATH=${storedCertPath}`);
}
const updatedEnv = lines.join('\n');
const parsedEnv = dotenv.parse(updatedEnv);
if (parsedEnv.DATABASE_URL !== databaseUrl || parsedEnv.DATABASE_CA_CERT_PATH !== storedCertPath) {
  throw new Error('La connexion ne peut pas être enregistrée correctement dans .env. Aucune modification écrite.');
}
await writeFile(envPath, updatedEnv, 'utf8');
console.log('La connexion PostgreSQL et le chemin du certificat ont été enregistrés dans .env. Le secret n’a pas été affiché.');
