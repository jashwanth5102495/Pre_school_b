"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const cors_1 = __importDefault(require("cors"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const morgan_1 = __importDefault(require("morgan"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const env_1 = require("./config/env");
const error_handler_1 = require("./middlewares/error-handler");
// Route imports
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const dashboard_routes_1 = __importDefault(require("./routes/dashboard.routes"));
const school_routes_1 = __importDefault(require("./routes/school.routes"));
const plan_routes_1 = __importDefault(require("./routes/plan.routes"));
const payment_routes_1 = __importDefault(require("./routes/payment.routes"));
const operations_routes_1 = __importDefault(require("./routes/operations.routes"));
const school_admin_routes_1 = __importDefault(require("./routes/school-admin.routes"));
const head_master_routes_1 = __importDefault(require("./routes/head-master.routes"));
const office_admin_routes_1 = __importDefault(require("./routes/office-admin.routes"));
const teacher_portal_routes_1 = __importDefault(require("./routes/teacher-portal.routes"));
const parent_portal_routes_1 = __importDefault(require("./routes/parent-portal.routes"));
const hierarchy_routes_1 = __importDefault(require("./routes/hierarchy.routes"));
const ota_routes_1 = __importDefault(require("./routes/ota.routes"));
const app = (0, express_1.default)();
// Trust reverse proxy (Cloudflare, Railway, Render, Vercel, Docker, Nginx)
// Essential for rate-limiting, secure cookies, and accurate client IP logging
app.set('trust proxy', 1);
// Security Middlewares
app.use((0, helmet_1.default)());
const allowedOrigins = env_1.env.CORS_ORIGINS.split(',').map((o) => o.trim());
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        // Allow all origins dynamically in deployment or development
        callback(null, true);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
}));
// High-capacity Rate Limiter (5,000 requests per 15 minutes) to prevent accidental throttling during testing
const apiLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 5000,
    skip: (req) => {
        // Never throttle health check or authentication endpoints
        return req.path.includes('/health') || req.path.includes('/auth/login') || req.path.includes('/auth/refresh');
    },
    message: {
        success: false,
        error: {
            code: 'TOO_MANY_REQUESTS',
            message: 'Too many requests from this IP, please try again after 15 minutes',
        },
    },
    standardHeaders: true,
    legacyHeaders: false,
});
app.use('/api/', apiLimiter);
// Core Middlewares
app.use((0, cookie_parser_1.default)());
app.use(express_1.default.json({ limit: '10mb' }));
app.use(express_1.default.urlencoded({ extended: true, limit: '10mb' }));
// Static file serving for uploads and downloads
app.use('/uploads', express_1.default.static(path_1.default.resolve(process.cwd(), 'uploads')));
app.use('/downloads', express_1.default.static(path_1.default.resolve(process.cwd(), 'public/downloads')));
// Frontend production static build resolution (supports Railway/Render single-service deployment)
const candidateDistPaths = [
    path_1.default.resolve(process.cwd(), '../frontend/dist'),
    path_1.default.resolve(process.cwd(), 'frontend/dist'),
    path_1.default.resolve(__dirname, '../../frontend/dist'),
    path_1.default.resolve(__dirname, '../../../frontend/dist'),
];
const resolvedFrontendDist = candidateDistPaths.find((p) => fs_1.default.existsSync(path_1.default.join(p, 'index.html')));
if (resolvedFrontendDist) {
    console.log(`[Static] Serving frontend production build from ${resolvedFrontendDist}`);
    app.use(express_1.default.static(resolvedFrontendDist));
}
if (env_1.env.NODE_ENV !== 'test') {
    app.use((0, morgan_1.default)('dev'));
}
// Health Check
app.get('/api/v1/health', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: env_1.env.NODE_ENV,
    });
});
// Swagger / OpenAPI Specification
const swaggerDoc = {
    openapi: '3.0.0',
    info: {
        title: 'School Management Multi-Tenant SaaS API',
        version: '1.0.0',
        description: 'Enterprise REST APIs for Super Admin and School Management Portals',
    },
    servers: [{ url: '/api/v1' }],
};
app.use('/api-docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swaggerDoc));
// Mount Versioned API Routes
app.use('/api/v1/auth', auth_routes_1.default);
app.use('/api/v1/super-admin/dashboard', dashboard_routes_1.default);
app.use('/api/v1/super-admin/schools', school_routes_1.default);
app.use('/api/v1/super-admin', plan_routes_1.default);
app.use('/api/v1/super-admin/payments', payment_routes_1.default);
app.use('/api/v1/super-admin', operations_routes_1.default);
// Mount School Portals API Routes
app.use('/api/v1/school/admin', school_admin_routes_1.default);
app.use('/api/v1/school/head-master', head_master_routes_1.default);
app.use('/api/v1/school/office', office_admin_routes_1.default);
app.use('/api/v1/school/teacher', teacher_portal_routes_1.default);
app.use('/api/v1/school/parent', parent_portal_routes_1.default);
// Mount Hierarchy Tree API Routes (Synchronized across all roles)
app.use('/api/v1/hierarchy', hierarchy_routes_1.default);
// Mount Self-Hosted Expo OTA Updates Protocol Routes
app.use('/api/v1/ota', ota_routes_1.default);
// Direct Android Teacher APK Download Endpoint
app.get('/api/v1/download/apk', (req, res) => {
    const apkCandidatePaths = [
        path_1.default.resolve(process.cwd(), '../mobile-app/SmartEdu-Teacher.apk'),
        path_1.default.resolve(process.cwd(), '../mobile-app/android/app/build/outputs/apk/release/app-release.apk'),
        path_1.default.resolve(process.cwd(), '../mobile-app/android/app/build/outputs/apk/debug/app-debug.apk'),
        path_1.default.resolve(process.cwd(), '../frontend/android/app/build/outputs/apk/debug/app-debug.apk'),
        path_1.default.resolve(process.cwd(), 'frontend/android/app/build/outputs/apk/debug/app-debug.apk'),
        path_1.default.resolve(process.cwd(), '../frontend/public/downloads/SmartEdu-Teacher.apk'),
        path_1.default.resolve(process.cwd(), 'public/downloads/SmartEdu-Teacher.apk'),
    ];
    const foundApk = apkCandidatePaths.find((p) => fs_1.default.existsSync(p));
    if (foundApk) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        return res.download(foundApk, 'SmartEdu-Teacher.apk');
    }
    return res.status(404).json({
        success: false,
        error: {
            code: 'APK_NOT_FOUND',
            message: 'APK build is in progress or not found. Please try again in a few moments.',
        },
    });
});
// Centralized Error Handler
app.use(error_handler_1.errorHandler);
// SPA catch-all fallback: Serve frontend index.html for any client-side route
if (resolvedFrontendDist) {
    app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/api-docs')) {
            return next();
        }
        res.sendFile(path_1.default.join(resolvedFrontendDist, 'index.html'));
    });
}
exports.default = app;
