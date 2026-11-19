import { MigrationInterface, QueryRunner } from "typeorm";

export class SiteVisits1795300000000 implements MigrationInterface {
    name = 'SiteVisits1795300000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "site_visits" ("day" date NOT NULL, "visitor" text NOT NULL, "country" text NOT NULL DEFAULT '', "entryPath" text NOT NULL DEFAULT '', "referrer" text NOT NULL DEFAULT '', "pageviews" integer NOT NULL DEFAULT '1', "firstSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "lastSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_cab12679b30769de664b708af24" PRIMARY KEY ("day", "visitor"))`);
        await queryRunner.query(`CREATE INDEX "IDX_ec255958e956af9b19313984cd" ON "site_visits"  ("lastSeenAt") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_ec255958e956af9b19313984cd"`);
        await queryRunner.query(`DROP TABLE "site_visits"`);
    }

}
