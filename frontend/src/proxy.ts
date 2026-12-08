import { NextResponse, type NextRequest } from 'next/server';
import { getEmbedConfig } from '@/features/embed/services/get-embed-config';
import { buildFrameAncestorsCsp } from '@/features/embed/utils/csp';

function extractPublicKey(pathname: string): string | null {
  const match = pathname.match(/^\/embed\/([^/]+)/);
  if (!match?.[1]) {
    return null;
  }

  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const publicKey = extractPublicKey(request.nextUrl.pathname);
  let allowedOrigins: string[] = [];

  if (publicKey) {
    try {
      const configResponse = await getEmbedConfig(publicKey);
      if (configResponse.success && configResponse.data) {
        allowedOrigins = configResponse.data.allowedOrigins;
      }
    } catch {
      allowedOrigins = [];
    }
  }

  const response = NextResponse.next();
  response.headers.set(
    'Content-Security-Policy',
    buildFrameAncestorsCsp(allowedOrigins),
  );

  return response;
}

export const config = {
  matcher: ['/embed/:publicKey*'],
};
