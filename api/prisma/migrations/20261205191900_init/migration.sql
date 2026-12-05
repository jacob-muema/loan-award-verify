-- CreateEnum
CREATE TYPE "Role" AS ENUM ('SUPER_ADMIN', 'DATA_ENTRY_CLERK', 'VALIDATOR', 'FINAL_VALIDATOR');

-- CreateEnum
CREATE TYPE "LetterStatus" AS ENUM ('PENDING_DATA_ENTRY', 'PENDING_VALIDATION', 'PENDING_FINAL_VALIDATION', 'VALIDATED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ValidationMode" AS ENUM ('DUAL_ENTRY_AUTO_MATCH', 'THIRD_VALIDATOR_RESOLVED');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loan_award_letters" (
    "id" SERIAL NOT NULL,
    "tracking_code" TEXT NOT NULL,
    "title" TEXT,
    "status" "LetterStatus" NOT NULL DEFAULT 'PENDING_DATA_ENTRY',
    "validation_mode" "ValidationMode",
    "uploaded_by_id" INTEGER,
    "document_path" TEXT,
    "document_name" TEXT,
    "document_mime_type" TEXT,
    "final_borrower_name" TEXT,
    "final_vendor" TEXT,
    "final_award_date" DATE,
    "final_total_amount" DECIMAL(14,2),
    "final_validator_id" INTEGER,
    "final_validator_notes" TEXT,
    "validated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loan_award_letters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "letter_entries" (
    "id" SERIAL NOT NULL,
    "letter_id" INTEGER NOT NULL,
    "pass_number" INTEGER NOT NULL,
    "entered_by_id" INTEGER NOT NULL,
    "borrower_full_name" TEXT NOT NULL,
    "vendor" TEXT NOT NULL,
    "award_date" DATE NOT NULL,
    "total_amount" DECIMAL(14,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "letter_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "validation_logs" (
    "id" SERIAL NOT NULL,
    "letter_id" INTEGER NOT NULL,
    "actor_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "validation_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "loan_award_letters_tracking_code_key" ON "loan_award_letters"("tracking_code");

-- CreateIndex
CREATE INDEX "loan_award_letters_status_idx" ON "loan_award_letters"("status");

-- CreateIndex
CREATE INDEX "letter_entries_entered_by_id_idx" ON "letter_entries"("entered_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "letter_entries_letter_id_pass_number_key" ON "letter_entries"("letter_id", "pass_number");

-- CreateIndex
CREATE INDEX "validation_logs_letter_id_idx" ON "validation_logs"("letter_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_award_letters" ADD CONSTRAINT "loan_award_letters_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_award_letters" ADD CONSTRAINT "loan_award_letters_final_validator_id_fkey" FOREIGN KEY ("final_validator_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "letter_entries" ADD CONSTRAINT "letter_entries_letter_id_fkey" FOREIGN KEY ("letter_id") REFERENCES "loan_award_letters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "letter_entries" ADD CONSTRAINT "letter_entries_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "validation_logs" ADD CONSTRAINT "validation_logs_letter_id_fkey" FOREIGN KEY ("letter_id") REFERENCES "loan_award_letters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "validation_logs" ADD CONSTRAINT "validation_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

