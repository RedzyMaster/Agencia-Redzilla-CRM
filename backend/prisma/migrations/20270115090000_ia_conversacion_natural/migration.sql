-- Conversación natural: encendida de fábrica.
ALTER TABLE "AiAgent" ADD COLUMN "naturalConversation" BOOLEAN NOT NULL DEFAULT true;
