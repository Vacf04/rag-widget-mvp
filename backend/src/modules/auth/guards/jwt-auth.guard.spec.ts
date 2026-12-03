import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { DrizzleDb } from '../../../infra/database/database.module.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

function createMockContext(headers: Record<string, string | undefined>) {
  const request: {
    headers: Record<string, string | undefined>;
    tenant?: { id: string; email: string };
  } = { headers };

  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;

  return { context, request };
}

function createMockReflector(isPublic = false): Reflector {
  return {
    getAllAndOverride: vi.fn().mockReturnValue(isPublic),
  } as unknown as Reflector;
}

function createMockDb(rows: Array<{ id: string; email: string }>) {
  const limit = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ limit });
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });
  return {
    db: { select } as unknown as DrizzleDb,
    select,
    from,
    where,
    limit,
  };
}

describe('JwtAuthGuard', () => {
  it('allows access without token when route is marked as @Public()', async () => {
    const jwtService = { verifyAsync: vi.fn() } as unknown as JwtService;
    const { db } = createMockDb([]);
    const guard = new JwtAuthGuard(jwtService, db, createMockReflector(true));
    const { context } = createMockContext({});

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
  });

  it('attaches tenant to request and returns true for a valid Bearer JWT of an existing tenant', async () => {
    const jwtService = {
      verifyAsync: vi.fn().mockResolvedValue({
        sub: 'tenant-1',
        email: 'admin@acme.com',
      }),
    } as unknown as JwtService;
    const { db } = createMockDb([{ id: 'tenant-1', email: 'admin@acme.com' }]);
    const guard = new JwtAuthGuard(jwtService, db, createMockReflector(false));
    const { context, request } = createMockContext({
      authorization: 'Bearer valid-jwt-token',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.tenant).toEqual({
      id: 'tenant-1',
      email: 'admin@acme.com',
    });
  });

  it('throws UnauthorizedException when Authorization header is missing', async () => {
    const jwtService = { verifyAsync: vi.fn() } as unknown as JwtService;
    const { db } = createMockDb([]);
    const guard = new JwtAuthGuard(jwtService, db, createMockReflector(false));
    const { context } = createMockContext({});

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when Authorization header is not Bearer', async () => {
    const jwtService = { verifyAsync: vi.fn() } as unknown as JwtService;
    const { db } = createMockDb([]);
    const guard = new JwtAuthGuard(jwtService, db, createMockReflector(false));
    const { context } = createMockContext({
      authorization: 'Basic abc123',
    });

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when JWT verification fails or token is expired', async () => {
    const jwtService = {
      verifyAsync: vi.fn().mockRejectedValue(new Error('jwt expired')),
    } as unknown as JwtService;
    const { db } = createMockDb([]);
    const guard = new JwtAuthGuard(jwtService, db, createMockReflector(false));
    const { context } = createMockContext({
      authorization: 'Bearer expired-token',
    });

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when tenant no longer exists in database', async () => {
    const jwtService = {
      verifyAsync: vi.fn().mockResolvedValue({
        sub: 'deleted-tenant-id',
        email: 'deleted@acme.com',
      }),
    } as unknown as JwtService;
    const { db } = createMockDb([]);
    const guard = new JwtAuthGuard(jwtService, db, createMockReflector(false));
    const { context } = createMockContext({
      authorization: 'Bearer valid-token-for-deleted-tenant',
    });

    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
