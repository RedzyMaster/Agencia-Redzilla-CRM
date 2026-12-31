-- Cómo reparte cada cuenta sus chats. Sin valor, el reparto de siempre.
ALTER TABLE "Account" ADD COLUMN "routingRules" JSONB;
