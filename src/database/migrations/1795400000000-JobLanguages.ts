import { MigrationInterface, QueryRunner } from "typeorm";

export class JobLanguages1795400000000 implements MigrationInterface {
    name = 'JobLanguages1795400000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "jobs" ADD "languages" text array NOT NULL DEFAULT '{}'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "jobs" DROP COLUMN "languages"`);
    }

}
