-- Ingreso con código al correo: códigos de un solo uso (solo su huella) y registros sin contraseña.
CREATE TABLE "AccessCode" (
    "id" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessCode_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AccessCode_clave_idx" ON "AccessCode"("clave");
CREATE INDEX "AccessCode_email_createdAt_idx" ON "AccessCode"("email", "createdAt");
CREATE INDEX "AccessCode_createdAt_idx" ON "AccessCode"("createdAt");

ALTER TABLE "PendingSignup" ALTER COLUMN "passwordHash" DROP NOT NULL;
