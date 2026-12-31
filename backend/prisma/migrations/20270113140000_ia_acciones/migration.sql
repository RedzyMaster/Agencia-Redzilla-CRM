-- Acciones del agente. Solo añade columnas: los agentes de hoy quedan sin ninguna encendida.
ALTER TABLE "AiAgent" ADD COLUMN "actions" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "AiSuggestion" ADD COLUMN "actions" JSONB;
