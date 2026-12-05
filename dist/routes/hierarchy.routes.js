"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const hierarchy_controller_1 = require("../controllers/hierarchy.controller");
const auth_1 = require("../middlewares/auth");
const router = (0, express_1.Router)();
// All hierarchy routes require valid authentication (Platform or School user)
router.use(auth_1.authenticate);
router.get('/tree', (req, res, next) => hierarchy_controller_1.hierarchyController.getTree(req, res, next));
router.post('/members', (req, res, next) => hierarchy_controller_1.hierarchyController.createMember(req, res, next));
router.patch('/members/:id', (req, res, next) => hierarchy_controller_1.hierarchyController.updateMember(req, res, next));
router.delete('/members/:id', (req, res, next) => hierarchy_controller_1.hierarchyController.deleteMember(req, res, next));
// Classes & Teacher Mapping routes directly from Hierarchy Tree
router.post('/classes', (req, res, next) => hierarchy_controller_1.hierarchyController.createClass(req, res, next));
router.delete('/classes/:id', (req, res, next) => hierarchy_controller_1.hierarchyController.deleteClass(req, res, next));
router.post('/sections', (req, res, next) => hierarchy_controller_1.hierarchyController.createSection(req, res, next));
router.post('/allocate', (req, res, next) => hierarchy_controller_1.hierarchyController.allocateTeacher(req, res, next));
router.delete('/allocate/:id', (req, res, next) => hierarchy_controller_1.hierarchyController.deleteAllocation(req, res, next));
// Class Subject Endpoints
router.post('/classes/:id/subjects', (req, res, next) => hierarchy_controller_1.hierarchyController.addSubjectToClass(req, res, next));
router.delete('/classes/:id/subjects/:subjectId', (req, res, next) => hierarchy_controller_1.hierarchyController.removeSubjectFromClass(req, res, next));
exports.default = router;
