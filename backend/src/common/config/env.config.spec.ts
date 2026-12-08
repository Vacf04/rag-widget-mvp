import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.config.js';

const validEnv = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/rag',
  REDIS_HOST: 'localhost',
  JWT_SECRET: 'super-secret-jwt-key-with-16-plus-chars',
  GROQ_API_KEY: 'gsk_test_key',
};

describe('validateEnv', () => {
  it('applies defaults and coerces numeric strings', () => {
    const result = validateEnv({
      ...validEnv,
      PORT: '4000',
      REDIS_PORT: '6380',
    });

    expect(result.NODE_ENV).toBe('development');
    expect(result.PORT).toBe(4000);
    expect(result.REDIS_PORT).toBe(6380);
    expect(result.UPLOAD_DIR).toBe('./uploads');
  });

  it('uses default PORT and REDIS_PORT when omitted', () => {
    const result = validateEnv(validEnv);

    expect(result.PORT).toBe(3001);
    expect(result.REDIS_PORT).toBe(6379);
  });

  it('defaults GROQ_MODEL to llama-3.1-8b-instant when omitted', () => {
    const result = validateEnv(validEnv);

    expect(result.GROQ_MODEL).toBe('llama-3.1-8b-instant');
  });

  it('accepts a non-empty GROQ_MODEL override and rejects empty string', () => {
    const overridden = validateEnv({
      ...validEnv,
      GROQ_MODEL: 'llama-3.3-70b-versatile',
    });
    expect(overridden.GROQ_MODEL).toBe('llama-3.3-70b-versatile');

    expect(() =>
      validateEnv({
        ...validEnv,
        GROQ_MODEL: '',
      }),
    ).toThrow(/GROQ_MODEL/);
  });

  it('throws when required variables are missing', () => {
    expect(() => validateEnv({})).toThrow(/Invalid environment variables/);
  });

  it('throws when JWT_SECRET has fewer than 16 characters', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        JWT_SECRET: 'short',
      }),
    ).toThrow(/JWT_SECRET must have at least 16 characters/);
  });

  it('throws when PORT is not a valid positive integer', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        PORT: 'not-a-number',
      }),
    ).toThrow(/PORT/);
  });

  it('throws when NODE_ENV is invalid', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        NODE_ENV: 'staging',
      }),
    ).toThrow(/NODE_ENV/);
  });
});
