import crypto from "crypto";

export interface EncryptedPayload {
  iv: string; // Base64
  authTag: string; // Base64
  ciphertext: string; // Base64
  version: number;
}

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12; // Standard 96-bit IV for GCM
const CURRENT_VERSION = 1;

const DEV_DEFAULT_KEY = "default-dev-erp-encryption-secret-key-32";

function getEncryptionKey(): Buffer {
  const envKey = process.env.ERP_ENCRYPTION_KEY || process.env.AUTH_SECRET || DEV_DEFAULT_KEY;
  if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    envKey === DEV_DEFAULT_KEY
  ) {
    throw new Error(
      "ERP_ENCRYPTION_KEY must be explicitly configured in production."
    );
  }
  if (envKey.length === 64 && /^[0-9a-fA-F]+$/.test(envKey)) {
    return Buffer.from(envKey, "hex");
  }
  return crypto.createHash("sha256").update(envKey).digest();
}

/**
 * Encrypts a plaintext string or object using AES-256-GCM authenticated encryption.
 */
export function encryptCredentials(data: string | Record<string, unknown>): EncryptedPayload {
  const text = typeof data === "string" ? data : JSON.stringify(data);
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
    version: CURRENT_VERSION,
  };
}

/**
 * Decrypts an AES-256-GCM payload. Validates the authentication tag to prevent tampering.
 */
export function decryptCredentials<T = unknown>(payload: EncryptedPayload): T {
  const key = getEncryptionKey();
  const iv = Buffer.from(payload.iv, "base64");
  const authTag = Buffer.from(payload.authTag, "base64");
  const ciphertext = Buffer.from(payload.ciphertext, "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  try {
    return JSON.parse(decrypted) as T;
  } catch {
    return decrypted as unknown as T;
  }
}

/**
 * Recursively redacts sensitive keys such as passwords, tokens, API keys, and client secrets.
 */
export function redactSensitiveData<T>(input: T): T {
  if (!input || typeof input !== "object") {
    return input;
  }

  if (Array.isArray(input)) {
    return input.map((item) => redactSensitiveData(item)) as unknown as T;
  }

  const sensitiveKeyPatterns = [
    /pass(word)?/i,
    /secret/i,
    /token/i,
    /api[_-]?key/i,
    /auth(entication)?/i,
    /cred(ential)?/i,
    /private[_-]?key/i,
  ];

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const isSensitive = sensitiveKeyPatterns.some((pattern) => pattern.test(key));
    if (isSensitive) {
      result[key] = "[REDACTED]";
    } else if (value && typeof value === "object") {
      result[key] = redactSensitiveData(value);
    } else {
      result[key] = value;
    }
  }

  return result as T;
}
