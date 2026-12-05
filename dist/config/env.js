"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const zod_1 = require("zod");
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../.env') });
// Support common cloud DB / JWT env var aliases cleanly on Railway
if (!process.env.DATABASE_URL && (process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL)) {
    process.env.DATABASE_URL = process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
}
const isRailway = Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID);
if (!process.env.JWT_ACCESS_SECRET) {
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
        process.env.JWT_ACCESS_SECRET = process.env.JWT_SECRET;
    }
    else if (isRailway) {
        console.warn('[Env] WARNING: JWT_ACCESS_SECRET not set in Railway variables. Using derived fallback; configure JWT_ACCESS_SECRET in Railway for persistent sessions.');
        process.env.JWT_ACCESS_SECRET = crypto_1.default
            .createHash('sha256')
            .update(`${process.env.RAILWAY_SERVICE_ID || 'smartedu'}-access-secret`)
            .digest('hex');
    }
}
if (!process.env.JWT_REFRESH_SECRET) {
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
        process.env.JWT_REFRESH_SECRET = `${process.env.JWT_SECRET}_refresh`;
    }
    else if (isRailway) {
        console.warn('[Env] WARNING: JWT_REFRESH_SECRET not set in Railway variables. Using derived fallback; configure JWT_REFRESH_SECRET in Railway for persistent sessions.');
        process.env.JWT_REFRESH_SECRET = crypto_1.default
            .createHash('sha256')
            .update(`${process.env.RAILWAY_SERVICE_ID || 'smartedu'}-refresh-secret`)
            .digest('hex');
    }
}
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(['development', 'production', 'test']).default('development'),
    PORT: zod_1.z.string().transform(Number).default('5000'),
    DATABASE_URL: zod_1.z.string().min(1, 'DATABASE_URL is required (Link Railway Postgres via DATABASE_URL=${{Postgres.DATABASE_URL}})'),
    JWT_ACCESS_SECRET: zod_1.z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
    JWT_REFRESH_SECRET: zod_1.z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
    FRONTEND_URL: zod_1.z.string().default('http://localhost:5173'),
    CORS_ORIGINS: zod_1.z.string().default('http://localhost:5173,http://localhost:3000'),
    REDIS_URL: zod_1.z.string().optional(),
    SMTP_HOST: zod_1.z.string().optional(),
    SMTP_PORT: zod_1.z.string().optional(),
    SMTP_USER: zod_1.z.string().optional(),
    SMTP_PASSWORD: zod_1.z.string().optional(),
    AWS_REGION: zod_1.z.string().optional(),
    AWS_S3_BUCKET: zod_1.z.string().optional(),
    AWS_ACCESS_KEY_ID: zod_1.z.string().optional(),
    AWS_SECRET_ACCESS_KEY: zod_1.z.string().optional(),
    AWS_ENDPOINT: zod_1.z.string().optional(),
    S3_ENDPOINT: zod_1.z.string().optional(),
    S3_BUCKET: zod_1.z.string().optional(),
    S3_ACCESS_KEY_ID: zod_1.z.string().optional(),
    S3_SECRET_ACCESS_KEY: zod_1.z.string().optional(),
    S3_REGION: zod_1.z.string().optional(),
    S3_FORCE_PATH_STYLE: zod_1.z.string().optional(),
    S3_PUBLIC_URL: zod_1.z.string().optional(),
    RAZORPAY_KEY_ID: zod_1.z.string().optional(),
    RAZORPAY_KEY_SECRET: zod_1.z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: zod_1.z.string().optional(),
});
const parsedEnv = envSchema.safeParse(process.env);
if (!parsedEnv.success) {
    console.error('❌ Invalid application environment configuration:');
    console.error(parsedEnv.error.format());
    process.exit(1);
}
exports.env = parsedEnv.data;
