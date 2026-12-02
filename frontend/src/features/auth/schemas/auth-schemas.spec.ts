import { describe, expect, it } from 'vitest';
import {
  loginSchema,
  registerSchema,
  updateAccountSchema,
} from '@/features/auth/schemas/auth-schemas';

describe('authSchemas', () => {
  describe('loginSchema', () => {
    it('accepts valid email and password', () => {
      const result = loginSchema.safeParse({
        email: '  acme@example.com  ',
        password: 'password123',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe('acme@example.com');
      }
    });

    it('rejects invalid email and empty password', () => {
      const result = loginSchema.safeParse({
        email: 'not-an-email',
        password: '',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((issue) => issue.path[0]);
        expect(paths).toContain('email');
        expect(paths).toContain('password');
      }
    });
  });

  describe('registerSchema', () => {
    it('accepts valid registration data with matching passwords', () => {
      const result = registerSchema.safeParse({
        name: 'Acme Corp',
        email: 'acme@example.com',
        password: 'strongpassword',
        confirmPassword: 'strongpassword',
      });

      expect(result.success).toBe(true);
    });

    it('rejects password shorter than 8 characters', () => {
      const result = registerSchema.safeParse({
        name: 'Acme Corp',
        email: 'acme@example.com',
        password: 'short',
        confirmPassword: 'short',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((issue) => issue.path[0] === 'password')).toBe(true);
      }
    });

    it('rejects mismatched confirmPassword', () => {
      const result = registerSchema.safeParse({
        name: 'Acme Corp',
        email: 'acme@example.com',
        password: 'strongpassword',
        confirmPassword: 'differentpassword',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some((issue) => issue.path[0] === 'confirmPassword'),
        ).toBe(true);
      }
    });
  });

  describe('updateAccountSchema', () => {
    it('accepts profile-only update without password fields', () => {
      const result = updateAccountSchema.safeParse({
        name: 'Acme Updated',
        email: 'updated@example.com',
      });

      expect(result.success).toBe(true);
    });

    it('requires currentPassword and matching confirmNewPassword when newPassword is provided', () => {
      const result = updateAccountSchema.safeParse({
        name: 'Acme Updated',
        email: 'updated@example.com',
        currentPassword: '',
        newPassword: 'newpassword123',
        confirmNewPassword: 'mismatch123',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const paths = result.error.issues.map((issue) => issue.path[0]);
        expect(paths).toContain('currentPassword');
        expect(paths).toContain('confirmNewPassword');
      }
    });

    it('accepts valid password change when all password fields match rules', () => {
      const result = updateAccountSchema.safeParse({
        name: 'Acme Updated',
        email: 'updated@example.com',
        currentPassword: 'oldpassword123',
        newPassword: 'newpassword123',
        confirmNewPassword: 'newpassword123',
      });

      expect(result.success).toBe(true);
    });
  });
});
