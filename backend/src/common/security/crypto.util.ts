import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Gera um token aleatório criptograficamente seguro (base64url). */
export function generateToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}

/** SHA-256 em hexadecimal — usado para armazenar tokens (nunca em texto puro). */
export function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

const ALGO = 'aes-256-gcm';
const VERSION = 'v1';

/**
 * Criptografia simétrica AES-256-GCM para segredos armazenados no servidor
 * (ex.: credenciais de equipamentos). Formato: v1:<iv>:<tag>:<ciphertext> (base64).
 */
export function encryptSecret(plain: string, keyBase64: string): string {
  const key = Buffer.from(keyBase64, 'base64');
  if (key.length !== 32) throw new Error('Chave de criptografia inválida');
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':');
}

export function decryptSecret(payload: string, keyBase64: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(':');
  if (version !== VERSION || !ivB64 || !tagB64 || !dataB64) throw new Error('Formato de segredo inválido');
  const key = Buffer.from(keyBase64, 'base64');
  const decipher = createDecipheriv(ALGO, key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
}
