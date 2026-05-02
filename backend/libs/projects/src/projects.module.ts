import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Organization } from './entities/organization.entity';
import { Project } from './entities/project.entity';
import { Environment } from './entities/environment.entity';
import { ApiKey } from './entities/api-key.entity';
import { Release } from './entities/release.entity';
import { ProjectsService } from './projects.service';

@Module({
  imports: [TypeOrmModule.forFeature([Organization, Project, Environment, ApiKey, Release])],
  providers: [ProjectsService],
  exports: [ProjectsService, TypeOrmModule],
})
export class ProjectsModule {}
