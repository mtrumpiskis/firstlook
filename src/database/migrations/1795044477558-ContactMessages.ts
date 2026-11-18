import { MigrationInterface, QueryRunner } from "typeorm";

export class ContactMessages1795044477558 implements MigrationInterface {
    name = 'ContactMessages1795044477558'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "contact_messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" text NOT NULL DEFAULT '', "email" text NOT NULL, "topic" text NOT NULL, "message" text NOT NULL, "page" text NOT NULL DEFAULT '', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "handledAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_b74f96eb2edd977ccfba6533293" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "contact_messages"`);
    }

}
