import { MigrationInterface, QueryRunner } from "typeorm";

export class JobSummaries1795020642458 implements MigrationInterface {
    name = 'JobSummaries1795020642458'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "job_summaries" ("jobId" uuid NOT NULL, "description" text NOT NULL, "summary" jsonb NOT NULL, "model" text NOT NULL, "inputTokens" integer NOT NULL DEFAULT '0', "outputTokens" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_571fc722f27c52bed8381eace8f" PRIMARY KEY ("jobId"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "job_summaries"`);
    }

}
