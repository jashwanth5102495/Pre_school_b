"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const school_admin_controller_1 = require("../controllers/school-admin.controller");
const auth_1 = require("../middlewares/auth");
const tenant_1 = require("../middlewares/tenant");
const rbac_1 = require("../middlewares/rbac");
const client_1 = require("@prisma/client");
const router = (0, express_1.Router)();
// Protect all school admin routes with Auth and Tenant isolation
router.use(auth_1.authenticate, tenant_1.enforceTenantContext);
// Staff management (School Admin, Head Master, Office Admin can create & view faculty)
router.get('/staff', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.OFFICE_ADMIN), (req, res) => school_admin_controller_1.schoolAdminController.getStaff(req, res));
router.post('/staff', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.OFFICE_ADMIN), (req, res) => school_admin_controller_1.schoolAdminController.createStaff(req, res));
router.patch('/staff/:id/reset-password', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.OFFICE_ADMIN), (req, res) => school_admin_controller_1.schoolAdminController.resetStaffPassword(req, res));
// Students & Classes (Office Admin, School Admin, Head Master & Teacher can enroll students; bulk CSV for Office Admin, Head Master, School Admin)
router.get('/students', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.OFFICE_ADMIN, client_1.SchoolRole.TEACHER), (req, res) => school_admin_controller_1.schoolAdminController.getStudents(req, res));
router.post('/students', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.OFFICE_ADMIN, client_1.SchoolRole.TEACHER), (req, res) => school_admin_controller_1.schoolAdminController.createStudent(req, res));
router.post('/students/bulk', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.OFFICE_ADMIN), (req, res) => school_admin_controller_1.schoolAdminController.bulkImportStudents(req, res));
router.get('/students/:id', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.OFFICE_ADMIN, client_1.SchoolRole.TEACHER), (req, res) => school_admin_controller_1.schoolAdminController.getStudentById(req, res));
router.put('/students/:id', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.OFFICE_ADMIN, client_1.SchoolRole.TEACHER), (req, res) => school_admin_controller_1.schoolAdminController.updateStudent(req, res));
router.get('/classes', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.OFFICE_ADMIN, client_1.SchoolRole.TEACHER), (req, res) => school_admin_controller_1.schoolAdminController.getClasses(req, res));
// Dashboard & Metrics
router.get('/dashboard', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN), (req, res) => school_admin_controller_1.schoolAdminController.getDashboard(req, res));
router.get('/fees/overview', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.OFFICE_ADMIN), (req, res) => school_admin_controller_1.schoolAdminController.getFeesOverview(req, res));
router.get('/attendance/overview', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER), (req, res) => school_admin_controller_1.schoolAdminController.getAttendanceOverview(req, res));
// School Profile
router.get('/profile', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN), (req, res) => school_admin_controller_1.schoolAdminController.getProfile(req, res));
router.put('/profile', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN), (req, res) => school_admin_controller_1.schoolAdminController.updateProfile(req, res));
exports.default = router;
