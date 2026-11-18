import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1794963525915 implements MigrationInterface {
    name = 'InitialSchema1794963525915'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "companies" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" text NOT NULL, "slug" text NOT NULL, "segment" text NOT NULL DEFAULT 'other', "hubs" text array NOT NULL DEFAULT '{}', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d4bc3e82a314fa9e29f652c2c22" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_b28b07d25e4324eee577de5496" ON "companies"  ("slug") `);
        await queryRunner.query(`CREATE TABLE "sources" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" uuid NOT NULL, "kind" text NOT NULL, "key" text NOT NULL, "enabled" boolean NOT NULL DEFAULT true, "lastRunAt" TIMESTAMP WITH TIME ZONE, "lastOkAt" TIMESTAMP WITH TIME ZONE, "lastJobCount" integer, "lastError" text, "consecutiveFailures" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_85523beafe5a2a6b90b02096443" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_900e17cdef45b506e5360f84c7" ON "sources"  ("companyId") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_689a1c3b0bf40c33c9f53aff63" ON "sources"  ("kind", "key") `);
        await queryRunner.query(`CREATE TABLE "snapshots" ("id" BIGSERIAL NOT NULL, "sourceId" uuid NOT NULL, "fetchedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "contentHash" text NOT NULL, "body" bytea NOT NULL, "jobCount" integer NOT NULL, CONSTRAINT "PK_f5661b5fd4224d23e26a631986b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_18818f48de0e25c132a4edcf1d" ON "snapshots"  ("sourceId") `);
        await queryRunner.query(`CREATE TABLE "jobs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" uuid NOT NULL, "sourceId" uuid NOT NULL, "externalId" text NOT NULL, "title" text NOT NULL, "location" text NOT NULL DEFAULT '', "region" text NOT NULL DEFAULT 'Other', "remote" boolean NOT NULL DEFAULT false, "department" text NOT NULL DEFAULT '', "family" text NOT NULL DEFAULT 'Other', "level" text NOT NULL DEFAULT 'Mid', "url" text NOT NULL, "postedAt" TIMESTAMP WITH TIME ZONE, "firstSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL, "lastSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL, "removedAt" TIMESTAMP WITH TIME ZONE, "lastEventType" text NOT NULL DEFAULT 'created', "lastEventAt" TIMESTAMP WITH TIME ZONE NOT NULL, "fingerprint" text NOT NULL, "linkedinCheckedAt" TIMESTAMP WITH TIME ZONE, "linkedinSeenAt" TIMESTAMP WITH TIME ZONE, "hidden" boolean NOT NULL DEFAULT false, "manualOverride" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_cf0a6c42b72fcc7f7c237def345" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_6ce4483dc65ed9d2e171269d80" ON "jobs"  ("companyId") `);
        await queryRunner.query(`CREATE INDEX "IDX_0ba04d0fbbceb75b2a812a0ce5" ON "jobs"  ("region") `);
        await queryRunner.query(`CREATE INDEX "IDX_f738d96039d9875c0bdda0485b" ON "jobs"  ("family") `);
        await queryRunner.query(`CREATE INDEX "IDX_8e8aa305dc72304aa862f4863b" ON "jobs"  ("firstSeenAt") `);
        await queryRunner.query(`CREATE INDEX "IDX_a8962b0c20f5eeaaf8c8c1e06c" ON "jobs"  ("removedAt") `);
        await queryRunner.query(`CREATE INDEX "IDX_134b54bcf73a18897f8f96f93c" ON "jobs"  ("fingerprint") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_4ecaaf25fc98c0f3f288c90340" ON "jobs"  ("sourceId", "externalId") `);
        await queryRunner.query(`CREATE TABLE "job_versions" ("id" BIGSERIAL NOT NULL, "jobId" uuid NOT NULL, "seenAt" TIMESTAMP WITH TIME ZONE NOT NULL, "fields" jsonb NOT NULL, CONSTRAINT "PK_7fbeee9902460d2bf4fa7a27c34" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_785d207a8bb8e76d83b308504f" ON "job_versions"  ("jobId") `);
        await queryRunner.query(`CREATE TABLE "job_events" ("id" BIGSERIAL NOT NULL, "jobId" uuid NOT NULL, "type" text NOT NULL, "at" TIMESTAMP WITH TIME ZONE NOT NULL, "changes" jsonb, CONSTRAINT "PK_77f0d06e95eed355f7a38f6093b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_39d203b83d661acd95c73c7f9a" ON "job_events"  ("jobId") `);
        await queryRunner.query(`CREATE INDEX "IDX_b8011b221016cbc33655d45609" ON "job_events"  ("at") `);
        await queryRunner.query(`CREATE TABLE "signups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" text NOT NULL, "company" text NOT NULL DEFAULT '', "tokenHash" text NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastSeenAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_00508d1ace4b24227069d2ffcda" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_290d891ad0759eb9328d0470ab" ON "signups"  ("email") `);
        await queryRunner.query(`CREATE INDEX "IDX_c906650e1cb6d2b8d67ba7fd39" ON "signups"  ("tokenHash") `);
        await queryRunner.query(`CREATE TABLE "api_keys" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "agencyName" text NOT NULL, "keyHash" text NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "revokedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_5c8a79801b44bd27b79228e1dad" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_df3b25181df0b4b59bd93f16e1" ON "api_keys"  ("keyHash") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_df3b25181df0b4b59bd93f16e1"`);
        await queryRunner.query(`DROP TABLE "api_keys"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c906650e1cb6d2b8d67ba7fd39"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_290d891ad0759eb9328d0470ab"`);
        await queryRunner.query(`DROP TABLE "signups"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b8011b221016cbc33655d45609"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_39d203b83d661acd95c73c7f9a"`);
        await queryRunner.query(`DROP TABLE "job_events"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_785d207a8bb8e76d83b308504f"`);
        await queryRunner.query(`DROP TABLE "job_versions"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4ecaaf25fc98c0f3f288c90340"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_134b54bcf73a18897f8f96f93c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a8962b0c20f5eeaaf8c8c1e06c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8e8aa305dc72304aa862f4863b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f738d96039d9875c0bdda0485b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0ba04d0fbbceb75b2a812a0ce5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6ce4483dc65ed9d2e171269d80"`);
        await queryRunner.query(`DROP TABLE "jobs"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_18818f48de0e25c132a4edcf1d"`);
        await queryRunner.query(`DROP TABLE "snapshots"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_689a1c3b0bf40c33c9f53aff63"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_900e17cdef45b506e5360f84c7"`);
        await queryRunner.query(`DROP TABLE "sources"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b28b07d25e4324eee577de5496"`);
        await queryRunner.query(`DROP TABLE "companies"`);
    }

}
