export function buildFrameAncestorsCsp(allowedOrigins: string[]): string {
  const sanitized = Array.from(
    new Set(
      allowedOrigins
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    ),
  );

  if (sanitized.length === 0) {
    return "frame-ancestors 'none'";
  }

  return `frame-ancestors ${sanitized.join(' ')}`;
}
