import { Router } from 'express';
import { SchoolRole } from '@prisma/client';
import { authenticate } from '../middlewares/auth';
import { enforceTenantContext } from '../middlewares/tenant';
import { requireSchoolRole } from '../middlewares/rbac';
import { parentPortalController } from '../controllers/parent-portal.controller';

const router = Router();

router.use(
  authenticate,
  enforceTenantContext,
  requireSchoolRole(SchoolRole.PARENT, SchoolRole.SCHOOL_ADMIN)
);

router.get('/dashboard', (req, res) => parentPortalController.getDashboard(req, res));
router.get('/children/:studentId/details', (req, res) =>
  parentPortalController.getChildDetails(req, res)
);

export default router;
