-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "retired_token_hashes" TEXT[] DEFAULT ARRAY[]::TEXT[];


-- Busca eficiente por token aposentado (detecção de reuso)
CREATE INDEX "sessions_retired_token_hashes_gin" ON "sessions" USING GIN ("retired_token_hashes");
