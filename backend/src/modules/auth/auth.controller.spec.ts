import { HttpStatus } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    register: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
    getMe: ReturnType<typeof vi.fn>;
    updateMe: ReturnType<typeof vi.fn>;
    deleteMe: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    authService = {
      register: vi.fn(),
      login: vi.fn(),
      getMe: vi.fn(),
      updateMe: vi.fn(),
      deleteMe: vi.fn(),
    };
    controller = new AuthController(authService as unknown as AuthService);
  });

  it('wraps register response in ApiResponse with status 201', async () => {
    authService.register.mockResolvedValue({ accessToken: 'jwt-123' });

    const response = await controller.register({
      name: 'Acme',
      email: 'admin@acme.com',
      password: 'password123',
    });

    expect(response).toEqual({
      success: true,
      status: HttpStatus.CREATED,
      message: 'Conta criada com sucesso',
      error: null,
      data: { accessToken: 'jwt-123' },
      meta: null,
    });
  });

  it('wraps login response in ApiResponse with status 200', async () => {
    authService.login.mockResolvedValue({ accessToken: 'jwt-456' });

    const response = await controller.login({
      email: 'admin@acme.com',
      password: 'password123',
    });

    expect(response).toEqual({
      success: true,
      status: HttpStatus.OK,
      message: 'Login realizado com sucesso',
      error: null,
      data: { accessToken: 'jwt-456' },
      meta: null,
    });
  });

  it('wraps getMe response in ApiResponse with status 200', async () => {
    const profile = {
      id: 'tenant-1',
      name: 'Acme',
      email: 'admin@acme.com',
      publicKey: 'pk_abc',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    authService.getMe.mockResolvedValue(profile);

    const response = await controller.getMe({
      id: 'tenant-1',
      email: 'admin@acme.com',
    });

    expect(authService.getMe).toHaveBeenCalledWith('tenant-1');
    expect(response.success).toBe(true);
    expect(response.status).toBe(HttpStatus.OK);
    expect(response.data).toEqual(profile);
  });

  it('wraps updateMe response in ApiResponse with status 200', async () => {
    const updated = {
      id: 'tenant-1',
      name: 'Acme New',
      email: 'new@acme.com',
      publicKey: 'pk_abc',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    authService.updateMe.mockResolvedValue(updated);

    const dto = { name: 'Acme New', email: 'new@acme.com' };
    const response = await controller.updateMe(
      { id: 'tenant-1', email: 'admin@acme.com' },
      dto,
    );

    expect(authService.updateMe).toHaveBeenCalledWith('tenant-1', dto);
    expect(response.success).toBe(true);
    expect(response.status).toBe(HttpStatus.OK);
    expect(response.data).toEqual(updated);
  });

  it('wraps deleteMe response in ApiResponse with status 200', async () => {
    authService.deleteMe.mockResolvedValue({ deleted: true });

    const response = await controller.deleteMe({
      id: 'tenant-1',
      email: 'admin@acme.com',
    });

    expect(authService.deleteMe).toHaveBeenCalledWith('tenant-1');
    expect(response).toEqual({
      success: true,
      status: HttpStatus.OK,
      message: 'Conta excluída com sucesso',
      error: null,
      data: { deleted: true },
      meta: null,
    });
  });
});
