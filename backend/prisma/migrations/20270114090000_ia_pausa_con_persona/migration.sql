-- Si Redzy se pausa en un chat cuando responde una persona (de fábrica sí, como hasta ahora).
ALTER TABLE "AiAgent" ADD COLUMN "pauseOnHumanReply" BOOLEAN NOT NULL DEFAULT true;
