export interface AllowedOrigin {
  id: string;
  origin: string;
  createdAt: string;
}

export interface WidgetConfig {
  publicKey: string;
  allowedOrigins: AllowedOrigin[];
}

export interface DeleteAllowedOriginResult {
  deleted: true;
}
