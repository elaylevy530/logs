import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ApiKey, Project } from '@app/projects';
import { ApiKeyType, ProjectContext } from '@app/common';
import { hashApiKey } from './key-hasher';

export interface ResolvedApiKey {
  apiKey: ApiKey;
  project: Project;
}

@Injectable()
export class ApiKeyService {
  constructor(
    @InjectRepository(ApiKey) private readonly apiKeys: Repository<ApiKey>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
  ) {}

  async resolve(plaintext: string, expectedType: ApiKeyType): Promise<ResolvedApiKey | null> {
    const hashedKey = hashApiKey(plaintext);
    const apiKey = await this.apiKeys.findOne({ where: { hashedKey, revokedAt: IsNull() } });
    if (!apiKey) return null;
    if (apiKey.type !== expectedType) return null;

    const project = await this.projects.findOne({ where: { id: apiKey.projectId } });
    if (!project) return null;

    void this.touchLastUsed(apiKey.id);
    return { apiKey, project };
  }

  toContext(resolved: ResolvedApiKey): ProjectContext {
    return {
      organizationId: resolved.project.organizationId,
      projectId: resolved.project.id,
    };
  }

  private async touchLastUsed(id: string): Promise<void> {
    try {
      await this.apiKeys.update({ id }, { lastUsedAt: new Date() });
    } catch {
      // best-effort; do not surface
    }
  }
}
