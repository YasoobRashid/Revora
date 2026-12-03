import { Router } from 'express';
import {
  signup,
  login,
  getProfile,
  updateProfile,
  uploadLicense,
  reviewUserVerification,
} from '../controllers/authController.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { upload } from '../config/upload.js';

const router = Router();

router.post('/signup', signup);
router.post('/login', login);

// Customer / User profile endpoints
router.get('/me', authenticate, getProfile);
router.get('/profile', authenticate, getProfile);
router.put('/profile', authenticate, updateProfile);

// OCR Identity Verification
router.post('/verify-license', authenticate, upload.single('license'), uploadLicense);

// Admin / Staff manual verification review
router.patch(
  '/users/:id/verification',
  authenticate,
  authorizeRoles('admin', 'staff'),
  reviewUserVerification
);

export default router;
