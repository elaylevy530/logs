import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1714300000000 implements MigrationInterface {
  name = 'InitialSchema1714300000000';

  public async up(qr: QueryRunner): Promise<void> {
    await qr.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await qr.query(`
      CREATE TABLE organizations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(200) NOT NULL,
        plan varchar(50) NOT NULL DEFAULT 'free',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);

    await qr.query(`
      CREATE TABLE projects (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        name varchar(200) NOT NULL,
        platform varchar(50) NOT NULL DEFAULT 'nestjs',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE INDEX idx_projects_org ON projects("organizationId")`);

    await qr.query(`
      CREATE TABLE environments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name varchar(50) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX uq_environments_project_name ON environments("projectId", name)`);

    await qr.query(`
      CREATE TABLE api_keys (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        type varchar(20) NOT NULL,
        prefix varchar(16) NOT NULL,
        "hashedKey" varchar(128) NOT NULL,
        label varchar(200),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "lastUsedAt" timestamptz,
        "revokedAt" timestamptz
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX uq_api_keys_hash ON api_keys("hashedKey")`);
    await qr.query(`CREATE INDEX idx_api_keys_project_type ON api_keys("projectId", type)`);

    await qr.query(`
      CREATE TABLE releases (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        version varchar(100) NOT NULL,
        "commitSha" varchar(80),
        "deployedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX uq_releases_project_version ON releases("projectId", version)`);

    await qr.query(`
      CREATE TABLE issues (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        fingerprint varchar(64) NOT NULL,
        type varchar(32) NOT NULL,
        "errorType" varchar(200),
        title varchar(500) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'open',
        "firstSeenAt" timestamptz NOT NULL,
        "lastSeenAt" timestamptz NOT NULL,
        "occurrenceCount" bigint NOT NULL DEFAULT 0,
        "affectedReleases" jsonb NOT NULL DEFAULT '[]',
        "severityScore" integer NOT NULL DEFAULT 0,
        "severityTier" varchar(16) NOT NULL DEFAULT 'low',
        "lastScoredAt" timestamptz,
        "resolvedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX uq_issues_project_fingerprint ON issues("projectId", fingerprint)`);
    await qr.query(`CREATE INDEX idx_issues_project_status_lastseen ON issues("projectId", status, "lastSeenAt" DESC)`);

    await qr.query(`
      CREATE TABLE issue_occurrence_daily (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "issueId" uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
        day date NOT NULL,
        count integer NOT NULL DEFAULT 0,
        "p95LatencyMs" integer
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX uq_issue_occ_daily ON issue_occurrence_daily("issueId", day)`);

    await qr.query(`
      CREATE TABLE events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        "environmentId" uuid REFERENCES environments(id) ON DELETE SET NULL,
        "releaseId" uuid REFERENCES releases(id) ON DELETE SET NULL,
        fingerprint varchar(64) NOT NULL,
        type varchar(32) NOT NULL,
        level varchar(16) NOT NULL DEFAULT 'error',
        "errorType" varchar(200),
        message text NOT NULL,
        stack jsonb NOT NULL DEFAULT '[]',
        "requestContext" jsonb NOT NULL DEFAULT '{}',
        "redactedPayload" jsonb NOT NULL DEFAULT '{}',
        "clientEventId" varchar(64),
        "receivedAt" timestamptz NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE INDEX idx_events_project_fp_received ON events("projectId", fingerprint, "receivedAt" DESC)`);
    await qr.query(`CREATE INDEX idx_events_project_received ON events("projectId", "receivedAt" DESC)`);
    await qr.query(
      `CREATE UNIQUE INDEX uq_events_client_event_id ON events("clientEventId") WHERE "clientEventId" IS NOT NULL`,
    );

    await qr.query(`
      CREATE TABLE alert_rules (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        name varchar(200) NOT NULL DEFAULT 'default',
        conditions jsonb NOT NULL,
        "cooldownMinutes" integer NOT NULL DEFAULT 30,
        enabled boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE INDEX idx_alert_rules_project_enabled ON alert_rules("projectId", enabled)`);

    await qr.query(`
      CREATE TABLE alerts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "projectId" uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        "issueId" uuid NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
        "ruleId" uuid REFERENCES alert_rules(id) ON DELETE SET NULL,
        "severityTier" varchar(16) NOT NULL,
        snapshot jsonb NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'new',
        "triggeredAt" timestamptz NOT NULL,
        "ackedBy" varchar(200),
        "ackedAt" timestamptz,
        "resolvedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await qr.query(`CREATE INDEX idx_alerts_project_status_triggered ON alerts("projectId", status, "triggeredAt" DESC)`);
    await qr.query(`CREATE INDEX idx_alerts_issue_triggered ON alerts("issueId", "triggeredAt" DESC)`);
  }

  public async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS alerts`);
    await qr.query(`DROP TABLE IF EXISTS alert_rules`);
    await qr.query(`DROP TABLE IF EXISTS events`);
    await qr.query(`DROP TABLE IF EXISTS issue_occurrence_daily`);
    await qr.query(`DROP TABLE IF EXISTS issues`);
    await qr.query(`DROP TABLE IF EXISTS releases`);
    await qr.query(`DROP TABLE IF EXISTS api_keys`);
    await qr.query(`DROP TABLE IF EXISTS environments`);
    await qr.query(`DROP TABLE IF EXISTS projects`);
    await qr.query(`DROP TABLE IF EXISTS organizations`);
  }
}
