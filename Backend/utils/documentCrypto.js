import crypto from 'node:crypto';

export const DOCUMENT_ENCRYPTION_ALGO = 'aes-256-gcm';
const IV_LENGTH = 12; // Standard 96-bit nonce for GCM
const KEY_LENGTH = 32; // 256-bit key

/**
 * Load and validate the 32-byte AES-256-GCM key from DOCUMENTS_ENCRYPTION_KEY.
 * Accepts either 64 hex characters or base64 encoding of 32 bytes.
 */
export function getDocumentEncryptionKey() {
  const raw = process.env.DOCUMENTS_ENCRYPTION_KEY?.trim() || '';
  if (!raw) {
    const err = new Error('Document encryption key is not configured on the server (DOCUMENTS_ENCRYPTION_KEY).');
    err.status = 503;
    throw err;
  }

  let key = null;
  if (/^[0-9a-f]{64}$/i.test(raw)) {
    key = Buffer.from(raw, 'hex');
  } else {
    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length === KEY_LENGTH) key = decoded;
  }

  if (!key || key.length !== KEY_LENGTH) {
    const err = new Error('DOCUMENTS_ENCRYPTION_KEY must be a 32-byte key (64 hex characters or base64).');
    err.status = 503;
    throw err;
  }

  return key;
}

export function createDocumentEncryptStream() {
  const key = getDocumentEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(DOCUMENT_ENCRYPTION_ALGO, key, iv);
  return {
    ivBase64: iv.toString('base64'),
    cipher,
  };
}

export function createDocumentDecryptStream(ivBase64, authTagBase64) {
  const key = getDocumentEncryptionKey();
  if (!ivBase64 || !authTagBase64) {
    const err = new Error('Document encryption metadata is incomplete.');
    err.status = 500;
    throw err;
  }
  const iv = Buffer.from(ivBase64, 'base64');
  const authTag = Buffer.from(authTagBase64, 'base64');
  if (iv.length !== IV_LENGTH || authTag.length !== 16) {
    const err = new Error('Document encryption metadata is invalid.');
    err.status = 500;
    throw err;
  }
  const decipher = crypto.createDecipheriv(DOCUMENT_ENCRYPTION_ALGO, key, iv);
  decipher.setAuthTag(authTag);
  return decipher;
}
