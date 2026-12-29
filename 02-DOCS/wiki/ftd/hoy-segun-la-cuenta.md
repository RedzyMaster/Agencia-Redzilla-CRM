---
author: RedzyMaster
branch: fix/seguimientos-hoy
status: in-progress
---
# «Hoy» de los seguimientos según la hora de la cuenta

## Intent
Los seguimientos «de hoy» se cortaban con la medianoche del servidor y no con la de la cuenta. Con el servidor en UTC, el día termina a las 7:00 p. m. de Colombia: un seguimiento para las 8 p. m. de hoy sale como «próximo», y después de las 7 p. m. los de mañana salen como «de hoy».

Dónde se nota:
- **Inicio**: la lista de seguimientos de hoy.
- **«Mi día» y «Requiere su atención»**: los seguimientos de hoy.
- **Redzy**: «seguimientos para hoy» del resumen del día.

Dónde no: la pantalla de **Seguimientos** reparte vencidos, hoy y próximos con la hora de quien la mira, y el número del menú cuenta solo los vencidos.

## Scope
- Dentro: `TasksService.list` (`today` y `upcoming`), `TasksService.counts` y `AnalyticsService.attention` cortan «hoy» en la medianoche de `Account.timezone`.
- Dentro: el ayudante `endOfDayInZone`, exacto también la víspera de un cambio de hora y donde la medianoche se repite. `startOfDayInZone` se movió a `common/time` y se reexporta desde donde estaba.
- Dentro: `TenancyService.zonaHorariaActual()`, para que `tasks` no lea la tabla de la cuenta.
- Fuera: `monthStart` de Informes, que también usa la hora del servidor (mueve la meta del mes unas horas el día 1). La prueba del tope de IA que solo pasa con la máquina en hora de Colombia. La pantalla de Seguimientos.

## Checklist
- [x] Reproducir con una prueba que falle por la causa. Ver Evidence.
- [x] Corregir la causa: la medianoche se calcula en la zona de la cuenta.
- [x] Controles: `pnpm lint`, `pnpm test`, `pnpm build` en `backend/`.
- [x] `rsc risk` nivel 1: un revisor con contexto nuevo. Dos detalles menores, corregidos.

## Evidence
- Causa: `setHours` usa la hora del proceso. `list` y `counts` en `tasks.service.ts`, `attention` en `analytics.service.ts`.
- Antes del arreglo, `tasks.service.hoy.spec.ts`: en esta máquina (hora de Colombia) 3 de 7 fallan, las de una cuenta en Tokio, con `lt: 2026-12-29T05:00Z` donde se esperaba `15:00Z`. Con `TZ=UTC`, como el servidor, fallan las 7, incluida «un seguimiento para las 8 de la noche de hoy en Bogotá cuenta como de hoy».
- Después del arreglo: `common/time`, `tasks`, `analytics` y la prueba de `zonaHorariaActual`, 59 pasan con la máquina en hora de Colombia, con `TZ=UTC` y con `TZ=Asia/Tokyo`.
- Arranque: una comprobación de una sola vez armó la aplicación completa (`AppModule`) y `TasksService` recibió `TenancyService`. Sin base ni Redis; el archivo se borró.
- Controles finales en `backend/`: `pnpm lint` 0 (solo avisos en archivos no tocados), `pnpm test` 345 archivos y 3.920 pruebas pasan, `pnpm build` 0.
- `rsc risk`: nivel 1. Un revisor con contexto nuevo, 0 bloqueantes y 2 menores, corregidos:
  - `endOfDayInZone` devolvía la segunda medianoche en Cuba y Azores, donde el reloj retrocede de la 01:00 a las 00:00. Ahora devuelve la primera; el revisor lo probó en 419 zonas con 0 errores, y aquí quedan los casos de La Habana, Azores, India y Nepal.
  - `zonaHorariaActual()` no tenía prueba: ahora `tenancy.service.zona.spec.ts`.
- Una corrida intermedia de `pnpm test` dejó 1 fallo por tiempo en `video-converter.spec.ts` (5,8 s con tope de 5 s) mientras la máquina corría otras tres cosas. Sola pasa (20 de 20) y en la corrida final pasó.
- Con `TZ=UTC` falla «el tope se cuenta… desde hoy a las 00:00» de `ai-gateway.service.spec.ts`: compara con la hora local de la máquina. Falla igual con el archivo original de `origin/desarrollo` (comprobado cambiando solo ese archivo). No se tocó.
- No ejecutado: `pnpm test:e2e` del servidor (necesita base y Redis) y las pruebas de pantalla (no cambió nada del navegador).
- No comprobado: en qué zona corre el servidor de producción. El `Dockerfile` y los archivos de composición del repositorio no fijan `TZ`; lo que tenga Dokploy solo se ve allá. Si ya corriera en hora de Colombia, el arreglo no cambia nada para las cuentas de Colombia y sí corrige las de otras zonas.

## Controles antes de la PR (2026-12-28, sobre `origin/desarrollo` en 342f8daf)
- Backend: `pnpm lint` 0, `pnpm test` 345 archivos y 3.920 pruebas pasan, `pnpm build` 0.
- Frontend (esta rama no lo cambia): `pnpm lint` sin errores (5 avisos en archivos no tocados), `pnpm build` bien.
- No ejecutado: `pnpm test:e2e` de `frontend/` (la batería completa de Playwright tarda horas y esta rama no cambia la pantalla) ni `pnpm test:e2e` de `backend/` (necesita base y Redis).
- `rsc risk --base origin/desarrollo`: nivel 1, sin aprobación humana obligatoria. Registro de revisión `hoy-segun-la-cuenta/closing`: ronda 1 de 3, 2 hallazgos, los 2 corregidos.
- Sin secretos en el cambio; autoría de la persona responsable.

## Next
La persona responsable aprobó abrir la PR el 2026-12-28. Ella la revisa y la fusiona a `desarrollo`.
