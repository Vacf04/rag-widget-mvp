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
