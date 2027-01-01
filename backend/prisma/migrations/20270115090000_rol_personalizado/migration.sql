-- Rol «Personalizado»: permisos propios de una persona (y de su invitación). Vacío = manda el rol.
ALTER TABLE "Membership" ADD COLUMN "permisos" JSONB;
ALTER TABLE "Invitation" ADD COLUMN "permisos" JSONB;
