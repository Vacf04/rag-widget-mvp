export interface AllowedOriginView {
  id: string;
  origin: string;
  createdAt: Date;
}

export interface WidgetConfigView {
  publicKey: string;
  allowedOrigins: AllowedOriginView[];
}

export interface DeleteAllowedOriginResult {
  deleted: true;
}
