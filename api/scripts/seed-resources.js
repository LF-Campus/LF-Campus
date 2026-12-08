import { readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { pool } from '../lib/db.js';
import { isPdfBuffer } from '../lib/security.js';
import { ensureBucket, putPdf } from '../lib/storage.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const pdfDirectory = resolve(root, 'assets', 'epreuves');
const source = await readFile(join(root, 'data', 'epreuves.js'), 'utf8');
const context = { window: {} };
runInNewContext(source, context, { timeout: 1000 });
const entries = context.window.EPREUVES_BASE;

if (!Array.isArray(entries)) throw new Error('data/epreuves.js ne contient pas une liste exploitable.');
await ensureBucket();

for (const item of entries) {
  const filePath = resolve(root, item.fichier);
  const pathFromPdfDirectory = relative(pdfDirectory, filePath);
  if (pathFromPdfDirectory.startsWith(`..${sep}`) || pathFromPdfDirectory === '..' || pathFromPdfDirectory === '') {
    throw new Error(`Chemin de PDF refusé: ${item.fichier}`);
  }
  const body = await readFile(filePath);
  if (!isPdfBuffer(body)) throw new Error(`Le fichier n'est pas un PDF valide: ${item.fichier}`);
  const objectKey = `resources/${item.id}.pdf`;
  await putPdf(objectKey, body, `${item.id}.pdf`);
  await pool.query(
    `INSERT INTO resources
      (id, title, subject, faculty, level, year, type, object_key, original_filename, size_bytes, added_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (id) DO NOTHING`,
    [
      item.id, item.titre, item.matiere, item.filiere, item.niveau, item.annee,
      item.type, objectKey, `${item.id}.pdf`, body.length, item.ajouteLe
    ]
  );
  console.log(`Ressource importée: ${item.id}`);
}

await pool.end();
