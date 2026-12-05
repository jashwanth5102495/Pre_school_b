import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Support common cloud DB / JWT env var aliases cleanly on Railway
if (!process.env.DATABASE_URL && (process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL)) {
  process.env.DATABASE_URL = process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
}

const isRailway = Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID);

if (!process.env.JWT_ACCESS_SECRET) {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    process.env.JWT_ACCESS_SECRET = process.env.JWT_SECRET;
  } else if (isRailway) {
    console.warn('[Env] WARNING: JWT_ACCESS_SECRET not set in Railway variables. Using derived fallback; configure JWT_ACCESS_SECRET in Railway for persistent sessions.');
    process.env.JWT_ACCESS_SECRET = crypto
      .createHash('sha256')
      .update(`${process.env.RAILWAY_SERVICE_ID || 'smartedu'}-access-secret`)
      .digest('hex');
  }
}

if (!process.env.JWT_REFRESH_SECRET) {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    process.env.JWT_REFRESH_SECRET = `${process.env.JWT_SECRET}_refresh`;
  } else if (isRailway) {
    console.warn('[Env] WARNING: JWT_REFRESH_SECRET not set in Railway variables. Using derived fallback; configure JWT_REFRESH_SECRET in Railway for persistent sessions.');
    process.env.JWT_REFRESH_SECRET = crypto
      .createHash('sha256')
      .update(`${process.env.RAILWAY_SERVICE_ID || 'smartedu'}-refresh-secret`)
      .digest('hex');
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().transform(Number).default('5000'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required (Link Railway Postgres via DATABASE_URL=${{Postgres.DATABASE_URL}})'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),
  REDIS_URL: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  AWS_REGION: z.string().optional(),
  AWS_S3_BUCKET: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_ENDPOINT: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.string().optional(),
  S3_PUBLIC_URL: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('❌ Invalid application environment configuration:');
  console.error(parsedEnv.error.format());
  process.exit(1);
}

export const env = parsedEnv.data;
