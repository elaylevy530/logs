import { createHash, randomBytes } from 'crypto';
import { ApiKeyType } from '@app/common';

const PREFIX_BY_TYPE: Record<ApiKeyType, string> = {
  ingest: 'bi_ing_',
  admin: 'bi_adm_',
};

export interface GeneratedApiKey {
  plaintext: string;
  prefix: string;
  hashedKey: string;
}

export function generateApiKey(type: ApiKeyType): GeneratedApiKey {
  const prefix = PREFIX_BY_TYPE[type];
  const random = randomBytes(24).toString('base64url');
  const plaintext = `${prefix}${random}`;
  return {
    plaintext,
    prefix: plaintext.slice(0, 12),
    hashedKey: hashApiKey(plaintext),
  };
}

export function hashApiKey(plaintext: string): string {
  return createHash('sha256').update(plaintext).digest('hex');
}

export function detectKeyType(plaintext: string): ApiKeyType | null {
  if (plaintext.startsWith(PREFIX_BY_TYPE.ingest)) return 'ingest';
  if (plaintext.startsWith(PREFIX_BY_TYPE.admin)) return 'admin';
  return null;
}
