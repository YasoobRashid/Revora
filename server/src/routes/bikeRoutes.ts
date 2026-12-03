import { Router } from 'express';
import {
  listBikes,
  getBikeById,
  addBike,
  updateBike,
  verifyOwnership,
  reviewBikeVerification,
  rentBike,
  returnBike,
  deleteBike,
} from '../controllers/bikeController.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';
import { upload } from '../config/upload.js';

const router = Router();

router.get('/', optionalAuthenticate, listBikes);
router.get('/:id', optionalAuthenticate, getBikeById);

router.post('/', authenticate, authorizeRoles('owner', 'admin'), addBike);
router.patch('/:id', authenticate, authorizeRoles('owner', 'admin', 'staff'), updateBike);
router.post(
  '/verify-ownership',
  authenticate,
  authorizeRoles('owner', 'admin'),
  upload.single('document'),
  verifyOwnership
);
router.patch(
  '/:id/verification',
  authenticate,
  authorizeRoles('admin', 'staff'),
  reviewBikeVerification
);
router.delete('/:id', authenticate, authorizeRoles('owner', 'admin'), deleteBike);

// Quick instant rental endpoints
router.post('/rent', authenticate, authorizeRoles('renter', 'customer', 'admin'), rentBike);
router.post('/return', authenticate, authorizeRoles('renter', 'customer', 'admin'), returnBike);

export default router;
