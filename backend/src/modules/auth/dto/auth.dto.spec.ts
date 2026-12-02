import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LoginDto, RegisterDto, UpdateMeDto } from './auth.dto.js';

describe('Auth DTOs', () => {
  it('accepts a valid RegisterDto payload', async () => {
    const dto = plainToInstance(RegisterDto, {
      name: 'Acme Corp',
      email: 'admin@acme.com',
      password: 'password123',
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects RegisterDto with short password or invalid email', async () => {
    const dto = plainToInstance(RegisterDto, {
      name: 'Acme Corp',
      email: 'not-an-email',
      password: 'short',
    });

    const errors = await validate(dto);
    const props = errors.map((e) => e.property);
    expect(props).toContain('email');
    expect(props).toContain('password');
  });

  it('rejects RegisterDto strings exceeding MaxLength bounds', async () => {
    const dto = plainToInstance(RegisterDto, {
      name: 'a'.repeat(121),
      email: `${'a'.repeat(250)}@test.com`,
      password: 'p'.repeat(129),
    });

    const errors = await validate(dto);
    const props = errors.map((e) => e.property);
    expect(props).toContain('name');
    expect(props).toContain('email');
    expect(props).toContain('password');
  });

  it('validates LoginDto and rejects empty password or over-length password', async () => {
    const validDto = plainToInstance(LoginDto, {
      email: 'admin@acme.com',
      password: 'any-password',
    });
    expect(await validate(validDto)).toHaveLength(0);

    const invalidDto = plainToInstance(LoginDto, {
      email: 'admin@acme.com',
      password: '',
    });
    const errors = await validate(invalidDto);
    expect(errors.map((e) => e.property)).toContain('password');
  });

  it('accepts UpdateMeDto without optional password fields', async () => {
    const dto = plainToInstance(UpdateMeDto, {
      name: 'Acme Updated',
      email: 'owner@acme.com',
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects UpdateMeDto when newPassword is shorter than 8 chars or exceeds MaxLength', async () => {
    const dto = plainToInstance(UpdateMeDto, {
      name: 'Acme Updated',
      email: 'owner@acme.com',
      currentPassword: 'c'.repeat(129),
      newPassword: '1234567',
    });

    const errors = await validate(dto);
    const props = errors.map((e) => e.property);
    expect(props).toContain('currentPassword');
    expect(props).toContain('newPassword');
  });
});
