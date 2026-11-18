import { MigrationInterface, QueryRunner } from "typeorm";

export class CompanyLogos1795022241495 implements MigrationInterface {
    name = 'CompanyLogos1795022241495'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "company_logos" ("companyId" uuid NOT NULL, "domain" text NOT NULL, "contentType" text, "body" bytea, "sourceUrl" text, "fetchedAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_276da0ab08f00661283eb6a6f93" PRIMARY KEY ("companyId"))`);
        await queryRunner.query(`ALTER TABLE "companies" ADD "domain" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN "domain"`);
        await queryRunner.query(`DROP TABLE "company_logos"`);
    }

}
