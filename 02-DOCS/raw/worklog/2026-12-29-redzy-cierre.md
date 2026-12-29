# 2026-12-29 · Cierre de Redzy antes del PR

- R1 (PR 374) entró antes que Redzy: al juntar, hubo que hacer que el asistente respetara el plan Básico. La prueba de pantalla que simula el plan marca solo la sesión; los frenos se prueban en el servidor.
- Una base de pruebas sembrada antes de un cambio de la siembra miente: las cuentas de demostración seguían en «Básico» y fallaron pruebas sanas. Volver a sembrar (o alinear el dato) cuando `prisma/seed.ts` cambie.
- `review ledger recover` solo admite fallas `blocker`.
- BullMQ no reemplaza un trabajo en cola con el mismo `jobId`: hay que quitarlo antes.
