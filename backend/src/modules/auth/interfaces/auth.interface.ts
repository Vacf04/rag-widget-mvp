export interface JwtPayload {
  sub: string;
  email: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedTenant {
  id: string;
  email: string;
}

export interface AuthTokenPayload {
  accessToken: string;
}

export interface TenantProfile {
  id: string;
  name: string;
  email: string;
  publicKey: string;
  createdAt: string;
}

export interface DeleteAccountResult {
  deleted: true;
}
