import { MigrationInterface, QueryRunner } from "typeorm";

export class JobGroups1795100000000 implements MigrationInterface {
    name = 'JobGroups1795100000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "jobs" ADD "groupedInto" uuid`);
        await queryRunner.query(`CREATE INDEX "IDX_9540887edc935b04d119d9a6be" ON "jobs" ("groupedInto") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_9540887edc935b04d119d9a6be"`);
        await queryRunner.query(`ALTER TABLE "jobs" DROP COLUMN "groupedInto"`);
    }

}
