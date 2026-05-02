import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Project } from './entities/project.entity';
import { Environment } from './entities/environment.entity';
import { Release } from './entities/release.entity';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Environment) private readonly environments: Repository<Environment>,
    @InjectRepository(Release) private readonly releases: Repository<Release>,
  ) {}

  async getProjectOrThrow(projectId: string): Promise<Project> {
    const p = await this.projects.findOne({ where: { id: projectId } });
    if (!p) throw new NotFoundException('project not found');
    return p;
  }

  async resolveEnvironment(projectId: string, name: string | undefined): Promise<Environment | null> {
    if (!name) return null;
    let env = await this.environments.findOne({ where: { projectId, name } });
    if (!env) {
      env = this.environments.create({ projectId, name });
      env = await this.environments.save(env);
    }
    return env;
  }

  async resolveRelease(
    projectId: string,
    version: string | undefined,
    commitSha?: string,
  ): Promise<Release | null> {
    if (!version) return null;
    let release = await this.releases.findOne({ where: { projectId, version } });
    if (!release) {
      release = this.releases.create({ projectId, version, commitSha: commitSha ?? null });
      release = await this.releases.save(release);
    }
    return release;
  }
}
