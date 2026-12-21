-- P4 · WhatsApp del dueño (columna opcional: las cuentas existentes quedan «pendientes») y registro de avisos de soporte.
ALTER TABLE "User" ADD COLUMN "whatsapp" TEXT;

CREATE TABLE "AvisoSoporte" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "plantilla" TEXT NOT NULL,
    "error" TEXT,
    "externalId" TEXT,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "enviadoAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AvisoSoporte_pkey" PRIMARY KEY ("id")
);

-- El mismo aviso no se envía dos veces a la misma cuenta en el mismo período.
CREATE UNIQUE INDEX "AvisoSoporte_accountId_tipo_periodo_key" ON "AvisoSoporte"("accountId", "tipo", "periodo");
CREATE INDEX "AvisoSoporte_estado_createdAt_idx" ON "AvisoSoporte"("estado", "createdAt");

ALTER TABLE "AvisoSoporte" ADD CONSTRAINT "AvisoSoporte_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
