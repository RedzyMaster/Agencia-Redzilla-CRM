-- Lo que el agente puede enviar: archivos y ubicaciones, y las propuestas que los llevan.
ALTER TABLE "AiAgentFile"
  ADD COLUMN "use" TEXT NOT NULL DEFAULT 'KNOWLEDGE',
  ADD COLUMN "whenToSend" TEXT,
  ADD COLUMN "lat" DOUBLE PRECISION,
  ADD COLUMN "lng" DOUBLE PRECISION,
  ADD COLUMN "address" TEXT,
  ALTER COLUMN "mimeType" DROP NOT NULL,
  ALTER COLUMN "sizeBytes" DROP NOT NULL,
  ALTER COLUMN "storageRef" DROP NOT NULL;

ALTER TABLE "AiSuggestion" ADD COLUMN "fileIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
