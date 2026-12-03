import { Router } from 'express';
import {
  checkAvailability,
  createNewBooking,
  listBookings,
  getBookingById,
  updateBookingStatus,
  makeLifecycleAction,
} from '../controllers/bookingController.js';
import { authenticate, authorizeRoles, optionalAuthenticate } from '../middleware/auth.js';

const router = Router();

router.get('/check-availability', optionalAuthenticate, checkAvailability);

router.get('/', authenticate, listBookings);
router.get('/:id', authenticate, getBookingById);
router.post('/', authenticate, authorizeRoles('renter', 'customer', 'admin'), createNewBooking);

router.patch('/:id/status', authenticate, updateBookingStatus);
router.post('/:id/confirm', authenticate, authorizeRoles('owner', 'staff', 'admin'), makeLifecycleAction('CONFIRMED'));
router.post('/:id/start', authenticate, makeLifecycleAction('ACTIVE'));
router.post('/:id/complete', authenticate, makeLifecycleAction('COMPLETED'));
router.post('/:id/cancel', authenticate, makeLifecycleAction('CANCELLED'));

export default router;
