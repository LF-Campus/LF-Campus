import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1),
  DATABASE_CA_CERT_PATH: z.string().trim().optional(),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(3),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('true'),
  S3_CREATE_BUCKET: z.enum(['true', 'false']).default('true'),
  FRONTEND_ORIGIN: z.string().url().optional()
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Configuration backend invalide:\n${issues.join('\n')}`);
}

const frontendOrigin = parsed.data.FRONTEND_ORIGIN ||
  process.env.RENDER_EXTERNAL_URL ||
  (parsed.data.NODE_ENV === 'development' ? 'http://127.0.0.1:3000' : null);
if (!frontendOrigin) {
  throw new Error('Définissez FRONTEND_ORIGIN ou utilisez un hébergeur qui fournit RENDER_EXTERNAL_URL.');
}

export const config = {
  environment: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  databaseUrl: parsed.data.DATABASE_URL,
  databaseCaCertPath: parsed.data.DATABASE_CA_CERT_PATH || null,
  sessionTtlDays: parsed.data.SESSION_TTL_DAYS,
  s3: {
    endpoint: parsed.data.S3_ENDPOINT,
    region: parsed.data.S3_REGION,
    bucket: parsed.data.S3_BUCKET,
    accessKeyId: parsed.data.S3_ACCESS_KEY_ID,
    secretAccessKey: parsed.data.S3_SECRET_ACCESS_KEY,
    forcePathStyle: parsed.data.S3_FORCE_PATH_STYLE === 'true',
    createBucket: parsed.data.S3_CREATE_BUCKET === 'true'
  },
  frontendOrigin: new URL(frontendOrigin).origin,
  secureCookies: parsed.data.NODE_ENV === 'production'
};
