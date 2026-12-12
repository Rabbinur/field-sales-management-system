const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
];

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
  "metadata.google.internal",
]);

export interface UrlValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validates external ERP/webhook URLs to prevent SSRF and unsafe URL schemes.
 */
export function validateExternalHttpUrl(
  rawUrl: string,
  options?: { allowInternalMock?: boolean; allowLocalStagingHttp?: boolean; isProduction?: boolean }
): UrlValidationResult {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { valid: false, reason: "URL must be a non-empty string." };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: "Malformed URL." };
  }

  const isProd = options?.isProduction ?? process.env.NODE_ENV === "production";
  const host = parsed.hostname.toLowerCase();

  if (parsed.username || parsed.password) {
    return { valid: false, reason: "Embedded credentials in URL are not allowed." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, reason: `Disallowed URL protocol: ${parsed.protocol}` };
  }

  // Explicit server-side local staging exception: only localhost / 127.0.0.1 over HTTP
  if (
    options?.allowLocalStagingHttp &&
    parsed.protocol === "http:" &&
    (host === "localhost" || host === "127.0.0.1")
  ) {
    return { valid: true };
  }

  if (isProd && parsed.protocol !== "https:") {
    return { valid: false, reason: "HTTPS is required for external URLs in production." };
  }

  if (options?.allowInternalMock && host === "mock-erp.internal") {
    return { valid: true };
  }

  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith(".local")) {
    return { valid: false, reason: `Restricted internal hostname: ${host}` };
  }

  if (PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(host))) {
    return { valid: false, reason: `Restricted private IP address: ${host}` };
  }

  return { valid: true };
}
