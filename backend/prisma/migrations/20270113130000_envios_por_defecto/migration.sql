-- Gerente y asesor usan plantillas y difusiones por defecto (el propietario o administrador puede quitarlo después).
UPDATE "Membership" SET "canManageTemplates" = true, "canSendBroadcasts" = true WHERE "role" IN ('MANAGER', 'ADVISOR');
UPDATE "Invitation" SET "canManageTemplates" = true, "canSendBroadcasts" = true WHERE "role" IN ('MANAGER', 'ADVISOR') AND "acceptedAt" IS NULL;
