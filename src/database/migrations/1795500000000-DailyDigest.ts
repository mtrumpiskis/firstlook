import { MigrationInterface, QueryRunner } from "typeorm";

export class DailyDigest1795500000000 implements MigrationInterface {
    name = 'DailyDigest1795500000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "signups" ADD "mailToken" text`);
        await queryRunner.query(`ALTER TABLE "signups" ADD "confirmedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "signups" ADD "confirmSentAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "signups" ADD "unsubscribedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "signups" ADD "lastDigestAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_b1c2d64028537cb20620ccf1ce" ON "signups" ("mailToken") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_b1c2d64028537cb20620ccf1ce"`);
        await queryRunner.query(`ALTER TABLE "signups" DROP COLUMN "lastDigestAt"`);
        await queryRunner.query(`ALTER TABLE "signups" DROP COLUMN "unsubscribedAt"`);
        await queryRunner.query(`ALTER TABLE "signups" DROP COLUMN "confirmSentAt"`);
        await queryRunner.query(`ALTER TABLE "signups" DROP COLUMN "confirmedAt"`);
        await queryRunner.query(`ALTER TABLE "signups" DROP COLUMN "mailToken"`);
    }

}
