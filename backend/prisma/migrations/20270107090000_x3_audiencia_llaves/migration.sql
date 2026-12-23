-- X3 · Ingreso propio del administrador: cada llave de renovación anota su audiencia («cliente» o «admin»).
-- Columna nueva con valor por defecto: las llaves existentes quedan como «cliente» y no cambian.
ALTER TABLE "RefreshToken" ADD COLUMN "audience" TEXT NOT NULL DEFAULT 'cliente';
