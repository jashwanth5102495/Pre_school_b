"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parentActivateSchema = exports.acceptInvitationSchema = exports.resetPasswordSchema = exports.forgotPasswordSchema = exports.loginSchema = void 0;
const zod_1 = require("zod");
exports.loginSchema = zod_1.z
    .object({
    email: zod_1.z.string().trim().min(1, 'User ID or Email is required').optional(),
    userId: zod_1.z.string().trim().min(1, 'User ID or Email is required').optional(),
    password: zod_1.z.string().min(1, 'Password is required'),
})
    .refine((data) => Boolean((data.userId || data.email || '').trim()), {
    message: 'Please enter a valid User ID or Email address',
    path: ['email'],
});
exports.forgotPasswordSchema = zod_1.z.object({
    email: zod_1.z
        .string()
        .trim()
        .toLowerCase()
        .min(1, 'Email is required')
        .email('Please enter a valid email address'),
});
exports.resetPasswordSchema = zod_1.z.object({
    token: zod_1.z.string().trim().min(1, 'Reset token is required'),
    password: zod_1.z.string().min(6, 'Password must be at least 6 characters long'),
});
exports.acceptInvitationSchema = zod_1.z.object({
    token: zod_1.z.string().trim().min(1, 'Invitation token is required'),
    password: zod_1.z.string().min(6, 'Password must be at least 6 characters long'),
    fullName: zod_1.z.string().trim().min(2, 'Full name must be at least 2 characters').optional(),
});
exports.parentActivateSchema = zod_1.z.object({
    identifier: zod_1.z.string().trim().min(3, 'Registered parent email or phone is required'),
    studentCode: zod_1.z.string().trim().min(2, 'Student code (e.g. STU-0001) is required'),
    password: zod_1.z.string().min(6, 'Password must be at least 6 characters long'),
    fullName: zod_1.z.string().trim().optional(),
});
