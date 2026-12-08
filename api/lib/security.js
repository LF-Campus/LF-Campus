import { createHash, randomBytes } from 'node:crypto';
import { basename } from 'node:path';

export const normalizeEmail = value => String(value ?? '').trim().toLowerCase();

export const createSessionToken = () => randomBytes(32).toString('base64url');

export const hashSessionToken = token =>
  createHash('sha256').update(token).digest('hex');

export const isPdfBuffer = buffer =>
  Buffer.isBuffer(buffer) &&
  buffer.length >= 5 &&
  buffer.subarray(0, 5).toString('ascii') === '%PDF-';

export const safeFilename = value =>
  basename(String(value ?? 'document.pdf').replace(/\\/g, '/'))
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 180) || 'document.pdf';
