import { MigrationInterface, QueryRunner } from "typeorm";

export class DigestFilters1795600000000 implements MigrationInterface {
    name = 'DigestFilters1795600000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "signups" ADD "regions" text array NOT NULL DEFAULT '{}'`);
        await queryRunner.query(`ALTER TABLE "signups" ADD "families" text array NOT NULL DEFAULT '{}'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "signups" DROP COLUMN "families"`);
        await queryRunner.query(`ALTER TABLE "signups" DROP COLUMN "regions"`);
    }

}
