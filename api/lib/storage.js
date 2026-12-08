import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { config } from './config.js';

export const s3 = new S3Client({
  endpoint: config.s3.endpoint,
  region: config.s3.region,
  forcePathStyle: config.s3.forcePathStyle,
  credentials: {
    accessKeyId: config.s3.accessKeyId,
    secretAccessKey: config.s3.secretAccessKey
  }
});

export async function ensureBucket() {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: config.s3.bucket }));
  } catch (error) {
    if (error.$metadata?.httpStatusCode !== 404 && error.name !== 'NotFound') {
      throw error;
    }
    if (!config.s3.createBucket) {
      throw new Error(`Le bucket S3 "${config.s3.bucket}" n'existe pas. Créez-le dans le tableau de bord du fournisseur.`);
    }
    await s3.send(new CreateBucketCommand({ Bucket: config.s3.bucket }));
  }
}

export async function putPdf(key, body, originalFilename) {
  await s3.send(new PutObjectCommand({
    Bucket: config.s3.bucket,
    Key: key,
    Body: body,
    ContentType: 'application/pdf',
    ContentDisposition: `attachment; filename="${originalFilename.replace(/["\\]/g, '_')}"`
  }));
}

export async function removeObject(key) {
  await s3.send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key }));
}

export async function getPdfObject(key) {
  const result = await s3.send(new GetObjectCommand({
    Bucket: config.s3.bucket,
    Key: key
  }));
  return result.Body;
}
