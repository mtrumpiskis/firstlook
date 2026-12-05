import { MigrationInterface, QueryRunner } from "typeorm";

export class JobWorkTypes1795700000000 implements MigrationInterface {
    name = 'JobWorkTypes1795700000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "jobs" ADD "feedWorkplace" text NOT NULL DEFAULT ''`);
        await queryRunner.query(`ALTER TABLE "jobs" ADD "feedEmployment" text NOT NULL DEFAULT ''`);
        await queryRunner.query(`ALTER TABLE "jobs" ADD "workplace" text`);
        await queryRunner.query(`ALTER TABLE "jobs" ADD "employment" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "jobs" DROP COLUMN "employment"`);
        await queryRunner.query(`ALTER TABLE "jobs" DROP COLUMN "workplace"`);
        await queryRunner.query(`ALTER TABLE "jobs" DROP COLUMN "feedEmployment"`);
        await queryRunner.query(`ALTER TABLE "jobs" DROP COLUMN "feedWorkplace"`);
    }

}
