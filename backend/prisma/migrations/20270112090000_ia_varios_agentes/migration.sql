-- Varios agentes de IA por cuenta. Solo añade: AiAgentConfig se conserva tal cual (volver atrás es desplegar la versión anterior).
CREATE TABLE "AiAgent" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Redzy',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "autoReply" BOOLEAN NOT NULL DEFAULT true,
    "trainingMode" BOOLEAN NOT NULL DEFAULT false,
    "testOnly" BOOLEAN NOT NULL DEFAULT false,
    "testPhones" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "instructions" TEXT NOT NULL DEFAULT '',
    "tone" TEXT,
    "knowledgeBase" TEXT NOT NULL DEFAULT '',
    "qualificationCriteria" JSONB NOT NULL DEFAULT '[]',
    "replyDelaySeconds" INTEGER NOT NULL DEFAULT 8,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AiAgent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AiAgentChannel" (
    "channelId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    CONSTRAINT "AiAgentChannel_pkey" PRIMARY KEY ("channelId")
);
CREATE INDEX "AiAgent_accountId_idx" ON "AiAgent"("accountId");
CREATE INDEX "AiAgentChannel_agentId_idx" ON "AiAgentChannel"("agentId");
ALTER TABLE "AiAgent" ADD CONSTRAINT "AiAgent_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AiAgentChannel" ADD CONSTRAINT "AiAgentChannel_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AiAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- El agente de cada cuenta que ya existe, con su configuración (o la de fábrica si no guardó ninguna).
INSERT INTO "AiAgent" ("id", "accountId", "name", "enabled", "autoReply", "trainingMode", "instructions", "tone", "knowledgeBase", "qualificationCriteria", "replyDelaySeconds", "updatedAt")
SELECT 'agt_' || a."id", a."id", COALESCE(c."name", 'Redzy'), COALESCE(c."enabled", true), COALESCE(c."autoReply", true), COALESCE(c."trainingMode", false),
       COALESCE(c."instructions", ''), c."tone", COALESCE(c."knowledgeBase", ''), COALESCE(c."qualificationCriteria", '[]'::jsonb), COALESCE(c."replyDelaySeconds", 8), CURRENT_TIMESTAMP
FROM "Account" a LEFT JOIN "AiAgentConfig" c ON c."accountId" = a."id";

INSERT INTO "AiAgentChannel" ("channelId", "agentId", "accountId")
SELECT ch."id", 'agt_' || ch."accountId", ch."accountId" FROM "ChannelConnection" ch;
