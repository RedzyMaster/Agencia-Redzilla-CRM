-- Modelo de la IA de arranque elegido en el administrador. Solo añade; sin filas, todo sigue con el de fábrica.
CREATE TABLE "PlatformAiModel" (
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformAiModel_pkey" PRIMARY KEY ("provider")
);
