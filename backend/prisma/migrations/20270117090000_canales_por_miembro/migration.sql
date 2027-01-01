-- Canales que puede ver cada miembro. Vacío = todos (así queda quien ya estaba).
ALTER TABLE "Membership" ADD COLUMN "channelIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Invitation" ADD COLUMN "channelIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
