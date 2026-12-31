ALTER TABLE "Invitation" ADD COLUMN "canManageTemplates" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invitation" ADD COLUMN "canSendBroadcasts" BOOLEAN NOT NULL DEFAULT false;
