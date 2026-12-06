"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const head_master_controller_1 = require("../controllers/head-master.controller");
const auth_1 = require("../middlewares/auth");
const tenant_1 = require("../middlewares/tenant");
const rbac_1 = require("../middlewares/rbac");
const client_1 = require("@prisma/client");
const router = (0, express_1.Router)();
// Head Master, School Admin, and Office Admin can access academic operations
router.use(auth_1.authenticate, tenant_1.enforceTenantContext, (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.HEAD_MASTER, client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.OFFICE_ADMIN));
router.get('/dashboard', (req, res) => head_master_controller_1.headMasterController.getDashboard(req, res));
// Leaves
router.get('/leaves', (req, res) => head_master_controller_1.headMasterController.getLeaveApplications(req, res));
router.put('/leaves/:id', (req, res) => head_master_controller_1.headMasterController.reviewLeave(req, res));
// Classes & Sections (read by school leadership & office; School Admin & Office Admin can create/delete classes & sections)
router.get('/classes', (req, res) => head_master_controller_1.headMasterController.getClassesAndSections(req, res));
router.post('/classes', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.OFFICE_ADMIN, client_1.SchoolRole.SCHOOL_ADMIN), (req, res) => head_master_controller_1.headMasterController.createClass(req, res));
router.delete('/classes/:id', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.OFFICE_ADMIN, client_1.SchoolRole.SCHOOL_ADMIN), (req, res) => head_master_controller_1.headMasterController.deleteClass(req, res));
router.post('/sections', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.OFFICE_ADMIN, client_1.SchoolRole.SCHOOL_ADMIN), (req, res) => head_master_controller_1.headMasterController.createSection(req, res));
// Teacher Allocations (ONLY Principal & HOD can allot teachers to classes)
router.get('/allocations', (req, res) => head_master_controller_1.headMasterController.getAllocations(req, res));
router.post('/allocations', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER), (req, res) => head_master_controller_1.headMasterController.createAllocation(req, res));
router.delete('/allocations/:id', (0, rbac_1.requireSchoolRole)(client_1.SchoolRole.SCHOOL_ADMIN, client_1.SchoolRole.HEAD_MASTER), (req, res) => head_master_controller_1.headMasterController.deleteAllocation(req, res));
// Timetable
router.get('/timetable', (req, res) => head_master_controller_1.headMasterController.getTimetable(req, res));
router.post('/timetable', (req, res) => head_master_controller_1.headMasterController.createTimetablePeriod(req, res));
router.delete('/timetable/:id', (req, res) => head_master_controller_1.headMasterController.deleteTimetablePeriod(req, res));
// Attendance Supervision
router.get('/attendance', (req, res) => head_master_controller_1.headMasterController.getAttendanceSupervision(req, res));
// Marks Moderation
router.get('/marks-review', (req, res) => head_master_controller_1.headMasterController.getMarksSubmissions(req, res));
router.get('/marks-review/:id', (req, res) => head_master_controller_1.headMasterController.getSubmissionDetails(req, res));
router.put('/marks-review/:id', (req, res) => head_master_controller_1.headMasterController.reviewMarksSubmission(req, res));
exports.default = router;
