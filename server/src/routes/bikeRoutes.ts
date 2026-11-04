import { Router } from 'express';
import { listBikes, addBike, rentBike, returnBike, deleteBike } from '../controllers/bikeController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, listBikes);
router.post('/', authenticate, addBike);
router.post('/rent', authenticate, rentBike);
router.post('/return', authenticate, returnBike);
router.delete('/:id', authenticate, deleteBike);

export default router;
