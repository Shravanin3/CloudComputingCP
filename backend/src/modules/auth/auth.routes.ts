import { Router } from 'express';
import { AuthController } from './auth.controller';
import { authenticate, requireRole } from '../../middleware/auth.middleware';
import { UserRole } from '@prisma/client';

const router = Router();

// Public endpoints
router.post('/register', AuthController.register);
router.post('/login', AuthController.login);

// Protected endpoints
router.get('/me', authenticate, AuthController.me);
router.put(
  '/payment-qr',
  authenticate,
  requireRole([UserRole.Owner, UserRole.Admin]),
  AuthController.updatePaymentQr
);
router.patch(
  '/payment-qr',
  authenticate,
  requireRole([UserRole.Owner, UserRole.Admin]),
  AuthController.updatePaymentQr
);

export default router;
