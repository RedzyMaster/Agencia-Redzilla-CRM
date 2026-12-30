-- La IA lee los archivos del cliente: lo entendido (o el motivo) queda junto al adjunto. Solo añade.
ALTER TYPE "AiTask" ADD VALUE 'READ';

ALTER TABLE "MessageAttachment" ADD COLUMN "readText" TEXT,
ADD COLUMN "readError" TEXT,
ADD COLUMN "readAt" TIMESTAMP(3);
