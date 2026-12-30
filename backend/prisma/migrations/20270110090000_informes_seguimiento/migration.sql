ALTER TYPE "AiTask" ADD VALUE 'ANALYZE';

CREATE TABLE "ConversationInsight" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "readUntil" TIMESTAMP(3) NOT NULL,
    "mood" TEXT NOT NULL,
    "problem" TEXT,
    "followUp" TEXT,
    "suggestion" TEXT,
    "promise" TEXT,
    "promiseDueAt" TIMESTAMP(3),
    "promiseDone" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ConversationInsight_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ConversationInsight_conversationId_key" ON "ConversationInsight"("conversationId");
CREATE INDEX "ConversationInsight_accountId_readUntil_idx" ON "ConversationInsight"("accountId", "readUntil");
ALTER TABLE "ConversationInsight" ADD CONSTRAINT "ConversationInsight_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConversationInsight" ADD CONSTRAINT "ConversationInsight_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PresenceLog" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "presence" "Presence" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PresenceLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PresenceLog_accountId_createdAt_idx" ON "PresenceLog"("accountId", "createdAt");
ALTER TABLE "PresenceLog" ADD CONSTRAINT "PresenceLog_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
