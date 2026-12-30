---
author: RedzyMaster
branch: feat/resumen-pestanas
status: in-progress
---
# A1 · Resumen del Básico con pestañas, fechas y gráficas

## Intent
El Resumen ya dice qué atender hoy, pero le faltaban estadísticas. La persona pidió, sobre la maqueta que aprobó
(«listo dale»), más datos útiles por pestañas, filtro de fechas y bloques con mejor orden, sin dañar las poses de Redzy.

## Scope
Dentro: pestañas Hoy, Clientes, Atención y Mensajes; atajos y calendario de fechas; gráficas; datos reales nuevos en
`GET /analytics/resumen`. El asesor ve solo «Hoy», con lo suyo.

Fuera: imágenes nuevas de Redzy; cambios en Informes; el agrupado por día de Informes (convierte la zona horaria al
revés, visto y no tocado).

Decisiones:
- «7 días» son 7 días de calendario (hoy incluido). Informes usa 7×24 h corridas, así que una cifra puede variar un poco.
- Más de 31 días se agrupa por semanas; máximo un año.
- Los avisos (número desconectado, plantilla rechazada) quedan en «Hoy» porque son urgentes.
- En el celular «Por responder» va antes que las cifras, para que se vea sin desplazar.

## Checklist
- [x] Servidor: datos por rango de fechas — prueba: `resumen` e2e y `analytics` unitarias
- [x] Pantalla: pestañas, calendario y bloques — prueba: Playwright en seis anchos
- [x] Controles del repositorio — ver `sdd/verifications/resumen-pestanas-2026-12-29.md`
- [x] Revisión independiente — 7 hallazgos corregidos
- [ ] PR a `desarrollo`

## Evidence
- Servidor: e2e de resumen 15/15; `vitest run src/modules/analytics` 65/65.
- Pantalla: `resumen-basico` y `version-basica`, 165 pasan y 15 se omiten; `tsc --noEmit` y `eslint` sin errores;
  `next build` y `nest build` terminan.

## Next
La persona responsable fusiona la PR.
