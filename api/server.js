import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import { z } from 'zod';
import { config } from './lib/config.js';
import { pool } from './lib/db.js';
import {
  createSessionToken,
  hashSessionToken,
  isPdfBuffer,
  normalizeEmail,
  safeFilename
} from './lib/security.js';
import { ensureBucket, getPdfObject, putPdf, removeObject } from './lib/storage.js';

const app = express();
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
app.set('trust proxy', config.environment === 'production' ? 1 : 'loopback');
const cookieName = 'ec_session';
const sessionMilliseconds = config.sessionTtlDays * 24 * 60 * 60 * 1000;
const levels = ['L1', 'L2', 'L3', 'M1', 'M2'];
const resourceTypes = ['Examen', 'Devoir', 'TD', 'TP', 'Rattrapage', 'Corrigé'];
const userInput = {
  name: z.string().trim().min(2).max(60),
  email: z.string().trim().email().max(254).transform(normalizeEmail),
  password: z.string().min(8).max(128),
  faculty: z.string().trim().min(2).max(60),
  level: z.enum(levels)
};
const resourceInput = z.object({
  title: z.string().trim().min(2).max(120),
  subject: z.string().trim().min(2).max(60),
  faculty: z.string().trim().min(2).max(60),
  level: z.enum(levels),
  year: z.coerce.number().int().min(2000).max(2100),
  type: z.enum(resourceTypes)
});

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HttpError(400, result.error.issues.map(issue => issue.message).join(' '));
  }
  return result.data;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    faculty: user.faculty,
    level: user.level,
    role: user.role
  };
}

function setSessionCookie(response, token) {
  response.cookie(cookieName, token, {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'lax',
    path: '/',
    maxAge: sessionMilliseconds
  });
}

async function createSession(response, userId) {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + sessionMilliseconds);
  await pool.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [hashSessionToken(token), userId, expiresAt]
  );
  setSessionCookie(response, token);
}

async function requireAuth(request, response, next) {
  const token = request.cookies[cookieName];
  if (!token) return next(new HttpError(401, 'Connexion requise.'));

  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.faculty, u.level, u.role
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
    [hashSessionToken(token)]
  );
  if (!result.rowCount) return next(new HttpError(401, 'Session expirée ou invalide.'));
  request.user = result.rows[0];
  next();
}

function requireAdmin(request, response, next) {
  if (request.user?.role !== 'admin') return next(new HttpError(403, 'Accès réservé à l’administration.'));
  next();
}

function mapResource(row) {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    faculty: row.faculty,
    level: row.level,
    year: row.year,
    type: row.type,
    downloads: Number(row.download_count),
    addedAt: row.added_at,
    sizeBytes: Number(row.size_bytes || 0),
    deletedAt: row.deleted_at || null
  };
}

app.disable('x-powered-by');
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      frameSrc: ["'self'", 'blob:'],
      imgSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com']
    }
  }
}));
app.use((request, response, next) => {
  const origin = request.get('origin');
  if (origin) {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      return next(new HttpError(403, 'Origine de requête refusée.'));
    }
    const localDevelopmentOrigin = config.environment === 'development' &&
      parsedOrigin.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(parsedOrigin.hostname);
    if (parsedOrigin.origin !== config.frontendOrigin && !localDevelopmentOrigin) {
      return next(new HttpError(403, 'Origine de requête refusée.'));
    }
    response.setHeader('Access-Control-Allow-Origin', parsedOrigin.origin);
    response.setHeader('Access-Control-Allow-Credentials', 'true');
    response.setHeader('Vary', 'Origin');
  }
  if (request.method === 'OPTIONS') {
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return response.sendStatus(204);
  }
  next();
});
app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez dans quelques minutes.' }
});

app.get('/api/health', async (request, response) => {
  await pool.query('SELECT 1');
  response.json({ status: 'ok' });
});

app.post('/api/auth/register', authRateLimit, async (request, response) => {
  const data = parse(z.object(userInput), request.body);
  const passwordHash = await argon2.hash(data.password, { type: argon2.argon2id });
  let inserted;
  try {
    inserted = await pool.query(
      `INSERT INTO users (id, name, email, password_hash, faculty, level)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, email, faculty, level, role`,
      [randomUUID(), data.name, data.email, passwordHash, data.faculty, data.level]
    );
  } catch (error) {
    if (error.code === '23505') throw new HttpError(409, 'Cette adresse e-mail est déjà utilisée.');
    throw error;
  }
  await createSession(response, inserted.rows[0].id);
  response.status(201).json({ user: publicUser(inserted.rows[0]) });
});

app.post('/api/auth/login', authRateLimit, async (request, response) => {
  const data = parse(z.object({
    email: userInput.email,
    password: userInput.password
  }), request.body);
  const result = await pool.query(
    'SELECT id, name, email, faculty, level, role, password_hash FROM users WHERE email = $1',
    [data.email]
  );
  const user = result.rows[0];
  if (!user || !(await argon2.verify(user.password_hash, data.password))) {
    throw new HttpError(401, 'E-mail ou mot de passe incorrect.');
  }
  await createSession(response, user.id);
  response.json({ user: publicUser(user) });
});

app.get('/api/auth/me', requireAuth, (request, response) => {
  response.json({ user: publicUser(request.user) });
});

app.post('/api/auth/logout', requireAuth, async (request, response) => {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [
    hashSessionToken(request.cookies[cookieName])
  ]);
  response.clearCookie(cookieName, {
    httpOnly: true,
    secure: config.secureCookies,
    sameSite: 'lax',
    path: '/'
  });
  response.status(204).end();
});

app.get('/api/resources', requireAuth, async (request, response) => {
  const query = parse(z.object({
    q: z.string().trim().max(100).default(''),
    faculty: z.string().trim().max(60).optional(),
    level: z.enum(levels).optional(),
    subject: z.string().trim().max(60).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    type: z.enum(resourceTypes).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(24),
    offset: z.coerce.number().int().min(0).max(100000).default(0),
    includeDeleted: z.enum(['true', 'false']).default('false')
  }), request.query);
  const clauses = [];
  const values = [];
  const add = (sql, value) => {
    values.push(value);
    clauses.push(sql.replace('?', `$${values.length}`));
  };
  if (query.includeDeleted !== 'true' || request.user.role !== 'admin') {
    clauses.push('deleted_at IS NULL');
  }
  if (query.q) {
    values.push(query.q);
    clauses.push(`(title ILIKE '%' || $${values.length} || '%' OR subject ILIKE '%' || $${values.length} || '%')`);
  }
  if (query.faculty) add('faculty = ?', query.faculty);
  if (query.level) add('level = ?', query.level);
  if (query.subject) add('subject = ?', query.subject);
  if (query.year) add('year = ?', query.year);
  if (query.type) add('type = ?', query.type);
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  values.push(query.limit, query.offset);
  const result = await pool.query(
    `SELECT id, title, subject, faculty, level, year, type, download_count, added_at,
            size_bytes, deleted_at
     FROM resources ${where}
     ORDER BY added_at DESC, id
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  response.json({ items: result.rows.map(mapResource), limit: query.limit, offset: query.offset });
});

app.get('/api/resources/:id', requireAuth, async (request, response) => {
  const result = await pool.query(
    `SELECT id, title, subject, faculty, level, year, type, download_count, added_at,
            size_bytes, deleted_at
     FROM resources WHERE id = $1 AND deleted_at IS NULL`,
    [request.params.id]
  );
  if (!result.rowCount) throw new HttpError(404, 'Ressource introuvable.');
  response.json({ resource: mapResource(result.rows[0]) });
});

app.get('/api/resources/:id/file', requireAuth, async (request, response) => {
  const result = await pool.query(
    'SELECT object_key, original_filename, size_bytes FROM resources WHERE id = $1 AND deleted_at IS NULL',
    [request.params.id]
  );
  if (!result.rowCount) throw new HttpError(404, 'Ressource introuvable.');
  const file = result.rows[0];
  const body = await getPdfObject(file.object_key);
  response.type('application/pdf');
  response.set({
    'Cache-Control': 'private, no-store',
    'Content-Disposition': `inline; filename="${safeFilename(file.original_filename)}"`,
    'Content-Length': String(file.size_bytes),
    'X-Content-Type-Options': 'nosniff'
  });
  await pipeline(body, response);
});

app.get('/api/me/favorites', requireAuth, async (request, response) => {
  const result = await pool.query(
    `SELECT r.id, r.title, r.subject, r.faculty, r.level, r.year, r.type,
            r.download_count, r.added_at, r.size_bytes
     FROM favorites f JOIN resources r ON r.id = f.resource_id
     WHERE f.user_id = $1 AND r.deleted_at IS NULL
     ORDER BY f.created_at DESC`,
    [request.user.id]
  );
  response.json({ items: result.rows.map(mapResource) });
});

app.put('/api/me/favorites/:id', requireAuth, async (request, response) => {
  const result = await pool.query(
    `INSERT INTO favorites (user_id, resource_id)
     SELECT $1, id FROM resources WHERE id = $2 AND deleted_at IS NULL
     ON CONFLICT DO NOTHING
     RETURNING resource_id`,
    [request.user.id, request.params.id]
  );
  if (!result.rowCount) {
    const exists = await pool.query(
      'SELECT 1 FROM resources WHERE id = $1 AND deleted_at IS NULL',
      [request.params.id]
    );
    if (!exists.rowCount) throw new HttpError(404, 'Ressource introuvable.');
  }
  response.status(204).end();
});

app.delete('/api/me/favorites/:id', requireAuth, async (request, response) => {
  await pool.query(
    'DELETE FROM favorites WHERE user_id = $1 AND resource_id = $2',
    [request.user.id, request.params.id]
  );
  response.status(204).end();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1.5 * 1024 * 1024, files: 1 }
});

app.post('/api/admin/resources', requireAuth, requireAdmin, upload.single('file'), async (request, response) => {
  const data = parse(resourceInput, request.body);
  if (!request.file || !isPdfBuffer(request.file.buffer)) {
    throw new HttpError(400, 'Sélectionnez un fichier PDF valide.');
  }
  const id = randomUUID();
  const objectKey = `resources/${id}.pdf`;
  const filename = safeFilename(request.file.originalname);
  await putPdf(objectKey, request.file.buffer, filename);
  try {
    const result = await pool.query(
      `INSERT INTO resources
        (id, title, subject, faculty, level, year, type, object_key, original_filename, size_bytes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, title, subject, faculty, level, year, type, download_count, added_at, size_bytes`,
      [
        id, data.title, data.subject, data.faculty, data.level, data.year,
        data.type, objectKey, filename, request.file.size, request.user.id
      ]
    );
    response.status(201).json({ resource: mapResource(result.rows[0]) });
  } catch (error) {
    try {
      await removeObject(objectKey);
    } catch (cleanupError) {
      console.error(`Impossible de supprimer l'objet orphelin ${objectKey}:`, cleanupError);
    }
    throw error;
  }
});

app.delete('/api/admin/resources/:id', requireAuth, requireAdmin, async (request, response) => {
  const result = await pool.query(
    'UPDATE resources SET deleted_at = NOW() WHERE id = $1 AND deleted_at IS NULL RETURNING id',
    [request.params.id]
  );
  if (!result.rowCount) throw new HttpError(404, 'Ressource introuvable.');
  response.status(204).end();
});

app.post('/api/admin/resources/:id/restore', requireAuth, requireAdmin, async (request, response) => {
  const result = await pool.query(
    'UPDATE resources SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL RETURNING id',
    [request.params.id]
  );
  if (!result.rowCount) throw new HttpError(404, 'Ressource supprimée introuvable.');
  response.status(204).end();
});

const frontendPages = new Set([
  'accueil.html', 'admin.html', 'connexion.html', 'epreuve.html', 'favoris.html',
  'index.html', 'inscription.html', 'profil.html', 'ressources.html', 'telechargements.html'
]);

app.get('/', (request, response) => response.sendFile(resolve(projectRoot, 'index.html')));
app.get('/manifest.webmanifest', (request, response) => response.sendFile(resolve(projectRoot, 'manifest.webmanifest')));
app.get('/:page.html', (request, response, next) => {
  const filename = `${request.params.page}.html`;
  if (!frontendPages.has(filename)) return next();
  response.sendFile(resolve(projectRoot, filename));
});
app.get('/sw.js', (request, response) => response.sendFile(resolve(projectRoot, 'sw.js')));
app.use('/assets/img', express.static(resolve(projectRoot, 'assets', 'img'), { dotfiles: 'deny' }));
app.use('/css', express.static(resolve(projectRoot, 'css'), { dotfiles: 'deny' }));
app.use('/js', express.static(resolve(projectRoot, 'js'), { dotfiles: 'deny' }));

app.use((request, response) => response.status(404).json({ error: 'Route introuvable.' }));

app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Le fichier dépasse la limite de 1,5 Mo.'
      : 'Le fichier envoyé ne peut pas être traité.';
    return response.status(400).json({ error: message });
  }
  const status = error.status ?? (error.code === '23505' ? 409 : 500);
  if (status >= 500) console.error('Erreur API:', error);
  response.status(status).json({
    error: status >= 500 ? 'Une erreur serveur est survenue.' : error.message
  });
});

try {
  await ensureBucket();
  app.listen(config.port, () => {
    console.log(`API Élève Campus disponible sur le port ${config.port}.`);
  });
} catch (error) {
  console.error('Impossible de démarrer l’API:', error);
  await pool.end();
  process.exitCode = 1;
}
