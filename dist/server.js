"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const app_1 = __importDefault(require("./app"));
const env_1 = require("./config/env");
const sockets_1 = require("./sockets");
const db_starter_1 = require("./config/db-starter");
const database_1 = require("./config/database");
async function bootstrap() {
    try {
        // 1. Ensure database is running
        await (0, db_starter_1.ensurePostgresRunning)();
        // 2. Test database connection
        await database_1.prisma.$connect();
        console.log('[Server] Successfully connected to PostgreSQL database.');
        // Auto-seed initial platform data if empty (e.g. on fresh Railway / cloud deployment)
        try {
            const platformUserCount = await database_1.prisma.platformUser.count();
            if (platformUserCount === 0) {
                console.log('[Server] Database is empty. Seeding initial super admin and starter school data...');
                const { execSync } = await Promise.resolve().then(() => __importStar(require('child_process')));
                execSync('npx tsx prisma/seed.ts', { stdio: 'inherit' });
                console.log('[Server] Initial database seeding completed.');
            }
        }
        catch (seedErr) {
            console.warn('[Server] Auto-seed check finished:', seedErr?.message || seedErr);
        }
        // 3. Create HTTP Server & initialize Sockets
        const server = http_1.default.createServer(app_1.default);
        (0, sockets_1.initializeSockets)(server);
        const PORT = Number(env_1.env.PORT) || 5000;
        server.listen(PORT, '0.0.0.0', () => {
            console.log(`=======================================================`);
            console.log(`🚀 Multi-Tenant School SaaS Backend running on port ${PORT}`);
            console.log(`📡 Health Check: http://localhost:${PORT}/api/v1/health`);
            console.log(`📖 API Docs:     http://localhost:${PORT}/api-docs`);
            console.log(`⚡ Environment:  ${env_1.env.NODE_ENV}`);
            console.log(`=======================================================`);
        });
        // Graceful Shutdown
        const shutdown = async (signal) => {
            console.log(`[Server] Received ${signal}. Gracefully terminating server...`);
            server.close(async () => {
                console.log('[Server] HTTP connections closed.');
                await database_1.prisma.$disconnect();
                console.log('[Server] Database pool disconnected.');
                process.exit(0);
            });
            setTimeout(() => {
                console.error('[Server] Forced shutdown after timeout.');
                process.exit(1);
            }, 10000);
        };
        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));
    }
    catch (error) {
        console.error('[Server] Critical failure during bootstrap:', error);
        process.exit(1);
    }
}
bootstrap();
