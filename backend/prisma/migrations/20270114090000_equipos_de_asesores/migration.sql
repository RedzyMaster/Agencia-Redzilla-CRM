ALTER TABLE "Conversation" ADD COLUMN "teamId" TEXT;

CREATE TABLE "Team" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "color" TEXT NOT NULL DEFAULT '#e52228',
  "channelIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "routingRules" JSONB,
  "lastAssignedUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TeamMember" (
  "teamId" TEXT NOT NULL,
  "membershipId" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("teamId","membershipId")
);

CREATE UNIQUE INDEX "Team_accountId_name_key" ON "Team"("accountId", "name");
CREATE INDEX "TeamMember_membershipId_idx" ON "TeamMember"("membershipId");
CREATE INDEX "Conversation_accountId_teamId_idx" ON "Conversation"("accountId", "teamId");

ALTER TABLE "Team" ADD CONSTRAINT "Team_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;
