import { MigrationInterface, QueryRunner } from "typeorm";

export class JobDescriptions1795023138595 implements MigrationInterface {
    name = 'JobDescriptions1795023138595'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "job_descriptions" ("jobId" uuid NOT NULL, "description" text, "attempts" integer NOT NULL DEFAULT '1', "fetchedAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_6df1677a5b7c776ee77afbe7046" PRIMARY KEY ("jobId"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "job_descriptions"`);
    }

}
