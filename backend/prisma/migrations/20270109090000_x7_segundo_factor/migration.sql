-- AlterTable
ALTER TABLE "User" ADD COLUMN     "totpActivadoAt" TIMESTAMP(3),
ADD COLUMN     "totpBloqueadoHasta" TIMESTAMP(3),
ADD COLUMN     "totpIntentos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totpSecreto" TEXT,
ADD COLUMN     "totpUltimoPaso" INTEGER;

-- CreateTable
CREATE TABLE "CodigoDeRecuperacion" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodigoDeRecuperacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CodigoDeRecuperacion_userId_codeHash_key" ON "CodigoDeRecuperacion"("userId", "codeHash");

-- AddForeignKey
ALTER TABLE "CodigoDeRecuperacion" ADD CONSTRAINT "CodigoDeRecuperacion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

