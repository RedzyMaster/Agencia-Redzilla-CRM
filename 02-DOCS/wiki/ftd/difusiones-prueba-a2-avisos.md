# Prueba inestable A2 de los avisos en vivo de difusiones

**Intención:** que el caso A2 de `backend/test/broadcasts-counters.e2e-spec.ts` deje de fallar a ratos (`expected 4 to be 2`).

**Causa:** la prueba contaba todos los avisos en vivo, también los de difusiones de pruebas anteriores. El sistema junta los avisos de cada difusión y manda el último hasta un segundo después; a veces caía dentro de la ventana de la prueba. El módulo `broadcasts` se comporta como debe.

**Alcance:** solo la prueba.

- [x] Reproducido sobre `origin/desarrollo` (2 de 6 corridas), con los dos avisos de más identificados como de otra difusión.
- [x] La prueba cuenta solo los avisos de su difusión y espera más de `NOTIFY_EVERY_MS`.
- [x] Con `sender.service.ts` avisando siempre a propósito, la prueba falla (antes la espera de 100 ms no lo habría visto).
- [x] 20 corridas seguidas del archivo: 19 de 19 en todas.
- [x] `pnpm lint`, `pnpm test` (3820 de 3820) y `pnpm build`. En la primera corrida de `pnpm test` falló por tiempos una prueba de `import-reader.spec.ts`; sola y en la segunda corrida completa pasó.
