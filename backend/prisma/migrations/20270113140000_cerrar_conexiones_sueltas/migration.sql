-- Hasta ahora el registro solo anotaba el botón «Ocupado», no las salidas: se cierra cada «conectado» suelto
-- para que la ficha y los informes no lo estiren hasta hoy.
INSERT INTO "PresenceLog" ("id", "accountId", "userId", "presence", "createdAt")
SELECT md5(u."id" || 'cierre'), u."accountId", u."userId", 'OFFLINE', u."createdAt" + interval '1 second'
FROM (
  SELECT DISTINCT ON ("accountId", "userId") "id", "accountId", "userId", "presence", "createdAt"
  FROM "PresenceLog"
  ORDER BY "accountId", "userId", "createdAt" DESC
) u
WHERE u."presence" = 'ONLINE';
