-- Archivos que cada agente sabe. Solo añade.
CREATE TABLE "AiAgentFile" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageRef" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'READING',
    "readText" TEXT,
    "readError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiAgentFile_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AiAgentFile_accountId_agentId_idx" ON "AiAgentFile"("accountId", "agentId");

ALTER TABLE "AiAgentFile" ADD CONSTRAINT "AiAgentFile_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AiAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
