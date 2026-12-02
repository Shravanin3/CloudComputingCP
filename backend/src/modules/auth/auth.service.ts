import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/database';
import { ENV } from '../../config/env';
import { RegisterInput, LoginInput, UpdatePaymentQrInput } from './auth.validation';
import { AzureStorageService } from '../../config/azureStorage';
import { UserRole } from '@prisma/client';

export class AuthService {
  /**
   * Provisions a new shop (Tenant) and its first administrative User (Owner)
   * in a single atomic database transaction.
   */
  static async register(input: RegisterInput) {
    const existingUser = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });

    if (existingUser) {
      const error: any = new Error('Email already registered');
      error.status = 409;
      throw error;
    }

    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(input.password, saltRounds);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Tenant (Shop)
      const tenant = await tx.tenant.create({
        data: {
          shopName: input.shopName,
          gstinNumber: input.gstinNumber,
          address: input.address,
        },
      });

      // Inject tenant context so RLS permits creating tenant-scoped entities
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant = '${tenant.id}'`);

      // 2. Create Initial Owner User
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: input.name,
          email: input.email.toLowerCase(),
          passwordHash,
          role: UserRole.Owner,
        },
      });

      // 3. Create Default Category
      await tx.category.create({
        data: {
          tenantId: tenant.id,
          name: 'General',
        },
      });

      return { tenant, user };
    });

    // 4. Generate Stateless JWT
    const token = this.generateToken(result.user.id, result.tenant.id, result.user.role, result.user.email);

    return {
      token,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        role: result.user.role,
      },
      tenant: this.serializeTenant(result.tenant),
    };
  }

  /**
   * Authenticates user credentials and returns signed JWT
   */
  static async login(input: LoginInput) {
    const user = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
      include: { tenant: true },
    });

    if (!user) {
      const error: any = new Error('Invalid email or password');
      error.status = 401;
      throw error;
    }

    const isMatch = await bcrypt.compare(input.password, user.passwordHash);
    if (!isMatch) {
      const error: any = new Error('Invalid email or password');
      error.status = 401;
      throw error;
    }

    const token = this.generateToken(user.id, user.tenantId, user.role, user.email);

    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      tenant: this.serializeTenant(user.tenant),
    };
  }

  /**
   * Retrieves profile of current authenticated user and shop
   */
  static async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: true },
    });

    if (!user) {
      const error: any = new Error('User not found');
      error.status = 404;
      throw error;
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
      tenant: this.serializeTenant(user.tenant),
    };
  }

  /**
   * Updates the shop's (Tenant) payment QR configuration:
   * supports either generating a QR from UPI/bank details or uploading a custom QR image.
   */
  static async updatePaymentQr(tenantId: string, input: UpdatePaymentQrInput) {
    const existingTenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!existingTenant) {
      const error: any = new Error('Shop tenant not found');
      error.status = 404;
      throw error;
    }

    const nextUpiId = input.upiId !== undefined ? input.upiId : existingTenant.upiId;
    const nextPayeeName =
      input.upiPayeeName !== undefined ? input.upiPayeeName : existingTenant.upiPayeeName;
    const nextBankAccount =
      input.bankAccountNumber !== undefined
        ? input.bankAccountNumber
        : existingTenant.bankAccountNumber;
    const nextBankIfsc =
      input.bankIfscCode !== undefined ? input.bankIfscCode : existingTenant.bankIfscCode;
    const nextBankName = input.bankName !== undefined ? input.bankName : existingTenant.bankName;

    let nextQrImageUrl = existingTenant.qrImageUrl;

    if (input.removeQrImage) {
      nextQrImageUrl = null;
    } else if (input.qrImageBase64) {
      const match = input.qrImageBase64.match(
        /^data:(image\/(png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/
      );
      if (!match) {
        const error: any = new Error('Invalid base64 QR image payload');
        error.status = 400;
        throw error;
      }

      const contentType = match[1];
      const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
      const buffer = Buffer.from(match[3], 'base64');

      const MAX_BYTES = 2 * 1024 * 1024;
      if (buffer.length > MAX_BYTES) {
        const error: any = new Error('QR image must be 2 MB or smaller');
        error.status = 400;
        throw error;
      }

      const blobName = `tenants/${tenantId}/payment-qr-${Date.now()}.${ext}`;
      nextQrImageUrl = await AzureStorageService.uploadPaymentQrImage(blobName, buffer, contentType);
    } else if (input.qrImageUrl !== undefined) {
      nextQrImageUrl = input.qrImageUrl;
    }

    if ((nextBankAccount && !nextBankIfsc) || (!nextBankAccount && nextBankIfsc)) {
      const error: any = new Error(
        'Both Bank Account Number and IFSC Code are required when adding bank details'
      );
      error.status = 400;
      throw error;
    }

    if (input.paymentQrMode === 'GENERATED') {
      const hasUpi = Boolean(nextUpiId);
      const hasBank = Boolean(nextBankAccount && nextBankIfsc);
      if (!hasUpi && !hasBank) {
        const error: any = new Error(
          'Enter a valid UPI ID or complete Bank Account & IFSC details to generate a QR code'
        );
        error.status = 400;
        throw error;
      }
    } else if (input.paymentQrMode === 'UPLOADED' && !nextQrImageUrl) {
      const error: any = new Error('Please upload or provide a QR code image for Uploaded QR mode');
      error.status = 400;
      throw error;
    }

    const updatedTenant = await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        paymentQrMode: input.paymentQrMode,
        upiId: nextUpiId,
        upiPayeeName: nextPayeeName,
        bankAccountNumber: nextBankAccount,
        bankIfscCode: nextBankIfsc,
        bankName: nextBankName,
        qrImageUrl: nextQrImageUrl,
      },
    });

    return {
      tenant: this.serializeTenant(updatedTenant),
    };
  }

  private static serializeTenant(tenant: any) {
    return {
      id: tenant.id,
      shopName: tenant.shopName,
      gstinNumber: tenant.gstinNumber,
      address: tenant.address,
      subscriptionTier: tenant.subscriptionTier,
      paymentQrMode: tenant.paymentQrMode ?? 'GENERATED',
      upiId: tenant.upiId ?? null,
      upiPayeeName: tenant.upiPayeeName ?? null,
      bankAccountNumber: tenant.bankAccountNumber ?? null,
      bankIfscCode: tenant.bankIfscCode ?? null,
      bankName: tenant.bankName ?? null,
      qrImageUrl: tenant.qrImageUrl ?? null,
    };
  }

  private static generateToken(userId: string, tenantId: string, role: UserRole, email: string): string {
    return jwt.sign(
      { userId, tenantId, role, email },
      ENV.JWT_SECRET,
      { expiresIn: ENV.JWT_EXPIRES_IN as any }
    );
  }
}
