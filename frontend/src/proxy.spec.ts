import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetEmbedConfig = vi.fn();

vi.mock('@/features/embed/services/get-embed-config', () => ({
  getEmbedConfig: (...args: unknown[]) => mockGetEmbedConfig(...args),
}));

import { config, proxy } from '@/proxy';

describe('proxy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sets CSP frame-ancestors header from tenant allowed origins', async () => {
    mockGetEmbedConfig.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: {
        tenantName: 'Acme Corp',
        allowedOrigins: ['https://acme.com', 'http://localhost:3000'],
      },
      meta: null,
    });

    const request = new NextRequest(
      'http://localhost:3000/embed/pk_live_acme',
    );
    const response = await proxy(request);

    expect(mockGetEmbedConfig).toHaveBeenCalledWith('pk_live_acme');
    expect(response.headers.get('Content-Security-Policy')).toBe(
      'frame-ancestors https://acme.com http://localhost:3000',
    );
  });

  it("sets frame-ancestors 'none' when tenant has zero allowed origins", async () => {
    mockGetEmbedConfig.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: {
        tenantName: 'Empty Origins Corp',
        allowedOrigins: [],
      },
      meta: null,
    });

    const request = new NextRequest(
      'http://localhost:3000/embed/pk_empty_origins',
    );
    const response = await proxy(request);

    expect(response.headers.get('Content-Security-Policy')).toBe(
      "frame-ancestors 'none'",
    );
  });

  it("sets frame-ancestors 'none' when tenant is not found", async () => {
    mockGetEmbedConfig.mockResolvedValueOnce({
      success: false,
      status: 404,
      message: 'Widget não encontrado.',
      error: 'Not Found',
      data: null,
      meta: null,
    });

    const request = new NextRequest('http://localhost:3000/embed/pk_unknown');
    const response = await proxy(request);

    expect(response.headers.get('Content-Security-Policy')).toBe(
      "frame-ancestors 'none'",
    );
  });

  it("sets frame-ancestors 'none' when backend lookup throws", async () => {
    mockGetEmbedConfig.mockRejectedValueOnce(new Error('Connection refused'));

    const request = new NextRequest('http://localhost:3000/embed/pk_boom');
    const response = await proxy(request);

    expect(response.headers.get('Content-Security-Policy')).toBe(
      "frame-ancestors 'none'",
    );
  });

  it('matches /embed/:publicKey* routes in proxy config', () => {
    expect(config.matcher).toEqual(['/embed/:publicKey*']);
  });
});
