-- AlterTable
ALTER TABLE "justifications" ADD COLUMN     "attachment_data" BYTEA;


-- Recria o índice GIN de detecção de reuso de token (removido indevidamente pela migration anterior)
CREATE INDEX IF NOT EXISTS "sessions_retired_token_hashes_gin" ON "sessions" USING GIN ("retired_token_hashes");
