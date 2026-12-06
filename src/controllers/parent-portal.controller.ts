import { Request, Response } from 'express';
import { parentPortalService } from '../services/parent-portal.service';
import { successResponse, errorResponse } from '../utils/response';

export class ParentPortalController {
  async getDashboard(req: Request, res: Response) {
    try {
      const data = await parentPortalService.getDashboard(
        req.tenantId!,
        req.user!.userId,
        req.user!.email
      );
      return successResponse(res, data, 'Parent dashboard retrieved successfully');
    } catch (error: any) {
      return errorResponse(res, error.message || 'Failed to load parent dashboard', 500);
    }
  }

  async getChildDetails(req: Request, res: Response) {
    try {
      const studentId = Array.isArray(req.params.studentId)
        ? req.params.studentId[0]
        : req.params.studentId;
      const data = await parentPortalService.getChildDetails(
        req.tenantId!,
        req.user!.userId,
        studentId,
        req.user!.email
      );
      return successResponse(res, data, 'Student details retrieved successfully');
    } catch (error: any) {
      const status = error.message?.startsWith('Forbidden') ? 403 : 400;
      return errorResponse(res, error.message || 'Failed to load student details', status);
    }
  }
}

export const parentPortalController = new ParentPortalController();
