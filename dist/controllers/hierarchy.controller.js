"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hierarchyController = exports.HierarchyController = void 0;
const hierarchy_service_1 = require("../services/hierarchy.service");
const response_1 = require("../utils/response");
const sockets_1 = require("../sockets");
const emitHierarchyUpdate = (schoolId) => {
    (0, sockets_1.broadcastToSuperAdmins)('hierarchy:updated', { schoolId: schoolId || null });
    if (schoolId) {
        (0, sockets_1.broadcastToTenant)(schoolId, 'hierarchy:updated', { schoolId });
    }
};
class HierarchyController {
    async getTree(req, res, next) {
        try {
            const schoolId = req.query.schoolId;
            const data = await hierarchy_service_1.hierarchyService.getHierarchyTree(schoolId, req.user);
            return (0, response_1.successResponse)(res, data, 'Hierarchy tree fetched successfully');
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to fetch hierarchy tree', 500);
        }
    }
    async createMember(req, res, next) {
        try {
            const result = await hierarchy_service_1.hierarchyService.createMember(req.body, req.user);
            emitHierarchyUpdate(req.body?.schoolId || req.tenantId || req.user?.schoolId);
            return (0, response_1.successResponse)(res, result, 'Member added to hierarchy successfully', 201);
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to create hierarchy member', 400);
        }
    }
    async updateMember(req, res, next) {
        try {
            const id = req.params.id;
            const type = req.query.type || 'STAFF';
            const updated = await hierarchy_service_1.hierarchyService.updateMember(id, type, req.body, req.user);
            emitHierarchyUpdate(req.body?.schoolId || req.tenantId || req.user?.schoolId);
            return (0, response_1.successResponse)(res, updated, 'Member updated successfully');
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to update hierarchy member', 400);
        }
    }
    async deleteMember(req, res, next) {
        try {
            const id = req.params.id;
            const type = req.query.type || 'STAFF';
            await hierarchy_service_1.hierarchyService.deleteMember(id, type);
            emitHierarchyUpdate(req.query.schoolId || req.tenantId || req.user?.schoolId);
            return (0, response_1.successResponse)(res, null, 'Member removed from hierarchy');
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to delete hierarchy member', 400);
        }
    }
    async createClass(req, res, next) {
        try {
            const schoolId = (req.body.schoolId || req.tenantId || req.user?.schoolId);
            const created = await hierarchy_service_1.hierarchyService.createClass(schoolId, req.body, req.user);
            emitHierarchyUpdate(schoolId);
            return (0, response_1.successResponse)(res, created, 'Academic class created in hierarchy', 201);
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to create academic class', 400);
        }
    }
    async createSection(req, res, next) {
        try {
            const schoolId = (req.body.schoolId || req.tenantId || req.user?.schoolId);
            const created = await hierarchy_service_1.hierarchyService.createSection(schoolId, req.body, req.user);
            emitHierarchyUpdate(schoolId);
            return (0, response_1.successResponse)(res, created, 'Section created successfully', 201);
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to create section', 400);
        }
    }
    async deleteClass(req, res, next) {
        try {
            const schoolId = (req.query.schoolId || req.tenantId || req.user?.schoolId);
            const classId = req.params.id;
            const deleted = await hierarchy_service_1.hierarchyService.deleteClass(schoolId, classId, req.user);
            emitHierarchyUpdate(deleted?.schoolId || schoolId);
            return (0, response_1.successResponse)(res, null, 'Class removed from hierarchy');
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to delete class', 400);
        }
    }
    async allocateTeacher(req, res, next) {
        try {
            const schoolId = (req.body.schoolId || req.tenantId || req.user?.schoolId);
            const allocation = await hierarchy_service_1.hierarchyService.allocateTeacher(schoolId, req.body, req.user);
            emitHierarchyUpdate(schoolId);
            return (0, response_1.successResponse)(res, allocation, 'Teacher connected to class successfully', 201);
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to allocate teacher to class', 400);
        }
    }
    async deleteAllocation(req, res, next) {
        try {
            const schoolId = (req.query.schoolId || req.tenantId || req.user?.schoolId);
            const allocationId = req.params.id;
            await hierarchy_service_1.hierarchyService.deleteAllocation(schoolId, allocationId);
            emitHierarchyUpdate(schoolId);
            return (0, response_1.successResponse)(res, null, 'Teacher allocation removed');
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to remove allocation', 400);
        }
    }
    async addSubjectToClass(req, res, next) {
        try {
            const schoolId = (req.body.schoolId || req.tenantId || req.user?.schoolId);
            const classId = req.params.id;
            const subjectId = req.body.subjectId;
            const cs = await hierarchy_service_1.hierarchyService.addSubjectToClass(schoolId, classId, subjectId);
            emitHierarchyUpdate(schoolId);
            return (0, response_1.successResponse)(res, cs, 'Subject added to class endpoint', 201);
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to add subject to class', 400);
        }
    }
    async removeSubjectFromClass(req, res, next) {
        try {
            const schoolId = (req.query.schoolId || req.tenantId || req.user?.schoolId);
            const classId = req.params.id;
            const subjectId = req.params.subjectId;
            await hierarchy_service_1.hierarchyService.removeSubjectFromClass(schoolId, classId, subjectId);
            emitHierarchyUpdate(schoolId);
            return (0, response_1.successResponse)(res, null, 'Subject removed from class');
        }
        catch (error) {
            return (0, response_1.errorResponse)(res, error.message || 'Failed to remove subject from class', 400);
        }
    }
}
exports.HierarchyController = HierarchyController;
exports.hierarchyController = new HierarchyController();
