import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { isPdfBuffer } from '../lib/security.js';

test('all bundled sample resources point to valid PDF files', async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const source = await readFile(join(root, 'data', 'epreuves.js'), 'utf8');
  const context = { window: {} };
  runInNewContext(source, context, { timeout: 1000 });
  const resources = context.window.EPREUVES_BASE;
  assert.equal(resources.length, 12);

  for (const resource of resources) {
    const filePath = resolve(root, resource.fichier);
    const fromPdfDirectory = relative(resolve(root, 'assets', 'epreuves'), filePath);
    assert.ok(!fromPdfDirectory.startsWith(`..${sep}`) && fromPdfDirectory !== '..');
    assert.ok(isPdfBuffer(await readFile(filePath)), `${resource.fichier} should contain a PDF signature`);
  }
});
