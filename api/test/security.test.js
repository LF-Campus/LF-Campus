import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessionToken,
  hashSessionToken,
  isPdfBuffer,
  normalizeEmail,
  safeFilename
} from '../lib/security.js';

test('normalizes email without changing non-case content', () => {
  assert.equal(normalizeEmail('  ETUDIANT@EXEMPLE.BJ '), 'etudiant@exemple.bj');
});

test('session tokens are opaque and stored as one-way hashes', () => {
  const token = createSessionToken();
  assert.notEqual(token, hashSessionToken(token));
  assert.equal(hashSessionToken(token).length, 64);
  assert.notEqual(createSessionToken(), token);
});

test('validates the PDF signature rather than only the filename', () => {
  assert.equal(isPdfBuffer(Buffer.from('%PDF-1.7\n')), true);
  assert.equal(isPdfBuffer(Buffer.from('not a pdf')), false);
  assert.equal(isPdfBuffer('data:application/pdf;base64,'), false);
});

test('normalizes uploaded filenames to safe printable names', () => {
  assert.equal(safeFilename('../../mon document.pdf'), 'mon_document.pdf');
  assert.equal(safeFilename(''), 'document.pdf');
});
