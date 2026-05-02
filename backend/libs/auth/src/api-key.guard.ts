import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ApiKeyType, InvalidApiKeyException, WrongApiKeyTypeException } from '@app/common';
import { ApiKeyService, ResolvedApiKey } from './api-key.service';

export const API_KEY_TYPE_META = 'api_key_type';
export const RequireApiKey = (type: ApiKeyType) => SetMetadata(API_KEY_TYPE_META, type);

export interface AuthenticatedRequest extends Request {
  apiKeyContext?: ResolvedApiKey;
}

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly apiKeyService: ApiKeyService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<ApiKeyType | undefined>(API_KEY_TYPE_META, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required) return true;

    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    const plaintext = extractKey(req);
    if (!plaintext) throw new InvalidApiKeyException('Missing API key');

    const resolved = await this.apiKeyService.resolve(plaintext, required);
    if (!resolved) {
      // Differentiate "wrong type" from "invalid" only if we can detect it cheaply.
      throw new InvalidApiKeyException();
    }
    if (resolved.apiKey.type !== required) throw new WrongApiKeyTypeException(required);

    req.apiKeyContext = resolved;
    return true;
  }
}

function extractKey(req: Request): string | null {
  const header = req.header('x-api-key');
  if (header && header.trim()) return header.trim();
  const auth = req.header('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return null;
}
