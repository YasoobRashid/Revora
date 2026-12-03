import { Router } from 'express';
import {
  listBranches,
  getBranch,
  createBranch,
  updateBranch,
  deleteBranch,
} from '../controllers/branchController.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuthenticate, listBranches);
router.get('/:id', optionalAuthenticate, getBranch);
router.post('/', authenticate, authorizeRoles('admin', 'staff', 'owner'), createBranch);
router.patch('/:id', authenticate, authorizeRoles('admin', 'staff', 'owner'), updateBranch);
router.delete('/:id', authenticate, authorizeRoles('admin', 'owner'), deleteBranch);

export default router;
