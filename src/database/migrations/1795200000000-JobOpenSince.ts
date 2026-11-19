import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * jobs.openSince: the earliest moment a role is known to have been listed.
 * Existing rows get the earlier of firstSeenAt and a plausible postedAt, then
 * reposts (a new id created as "reposted" for a role closed in the 30 days
 * before) inherit the closed job's value, a few passes deep for chains.
 */
export class JobOpenSince1795200000000 implements MigrationInterface {
    name = 'JobOpenSince1795200000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "jobs" ADD "openSince" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`UPDATE "jobs" SET "openSince" = CASE
            WHEN "postedAt" >= '2000-01-01' AND "postedAt" < "firstSeenAt" THEN "postedAt"
            ELSE "firstSeenAt" END`);
        for (let pass = 0; pass < 5; pass++) {
            await queryRunner.query(`UPDATE "jobs" j SET "openSince" = r."since"
                FROM (
                    SELECT n."id", MIN(o."openSince") AS "since"
                    FROM "jobs" n
                    JOIN "jobs" o ON o."companyId" = n."companyId" AND o."fingerprint" = n."fingerprint" AND o."id" <> n."id"
                        AND o."removedAt" IS NOT NULL AND o."removedAt" <= n."firstSeenAt"
                        AND o."removedAt" > n."firstSeenAt" - interval '30 days'
                    WHERE EXISTS (SELECT 1 FROM "job_events" e WHERE e."jobId" = n."id" AND e."type" = 'reposted' AND (e."changes" IS NULL OR e."changes" = 'null'::jsonb))
                    GROUP BY n."id"
                ) r
                WHERE j."id" = r."id" AND r."since" < j."openSince"`);
        }
        await queryRunner.query(`ALTER TABLE "jobs" ALTER COLUMN "openSince" SET NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_684a1f1191e74b2c6405ffba54" ON "jobs" ("openSince") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_684a1f1191e74b2c6405ffba54"`);
        await queryRunner.query(`ALTER TABLE "jobs" DROP COLUMN "openSince"`);
    }

}
