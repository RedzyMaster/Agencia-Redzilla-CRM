---
type: verification
title: Verificación — X5 · «Entrar» como sesión de soporte acotada
description: Qué se corrió, con qué resultado, y qué quedó sin cubrir antes del PR de X5.
tags: [sdd, verification, admin, auditoria]
timestamp: 2026-12-22T18:30:00Z
topic: sdd
slug: x5-entrar-soporte-acotado
branch: feat/x5-admin-aparte
---

# Verificación — X5 · «Entrar» como sesión de soporte acotada (2026-12-22)

Entorno propio de esta rama: base `redzy_e2e_x5`, API en 4343, web en 3343, Redis `6380/4`.

## Lo que se corrió

| Control | Resultado |
|---|---|
| `backend` lint (`oxlint --type-aware src/ test/`) | Limpio (0 errores; solo los avisos que ya traía `desarrollo`) |
| `backend` pruebas (`vitest run`) | 3812 de 3813 en la corrida completa; la que falló (`web-push.client.node.spec.ts`, ajena a X5) pasa sola: se cayó por carga de la máquina |
| `backend` build (`nest build`) | Limpio |
| API e2e: `soporte-acotado`, `auditoria-admin`, `cuenta-bloqueada`, `push-subscriptions` | Todas pasan (última corrida tras integrar `desarrollo`: 31 de 31 en tres archivos) |
| `frontend` tipos (`tsc --noEmit`) y lint (`eslint`) | Limpios (0 errores) |
| `frontend` build (`next build`) | Limpio |
| Playwright `soporte-acotado.spec.ts` a 375 px y 1366 px | 16 de 16 |
| Playwright `auditoria-admin.spec.ts` a 375 px y 1366 px | Pasa, salvo «la entrada Auditoría está en el menú» a 375 px: busca el botón «Perfil y más secciones», que no existe en el código de `desarrollo` (ajeno a X5) |

No se corrió la batería completa de Playwright (unas 4775 pruebas, varias horas): solo las pantallas que toca X5.

## Criterios de aceptación

| # | Criterio | Prueba que lo demuestra |
|---|---|---|
| 1 | Aviso permanente con «Salir» | Playwright: «al entrar, el aviso…», «dentro de un chat…», «el aviso sale aunque la sesión…» |
| 2 | Sin permiso no escribe | `account.guard.entrada.spec.ts`; API e2e «al entrar, el operador lee pero no escribe» |
| 3 | Permiso con motivo, 30 minutos | `entrada-de-operador.spec.ts`; API e2e «con el permiso…» y «pasados los 30 minutos…» |
| 4 | Todo auditado | Guardia (anota antes de ejecutar), `admin-audit.service.spec.ts` (método y ruta), API e2e «la auditoría del administrador…» |
| 5 | Caduca a las 8 horas y al salir | `entrada-de-operador.spec.ts`; API e2e «Salir cierra la entrada» y «la entrada caduca a las 8 horas» |
| 6 | Tiempo real | `realtime.gateway.entrada.spec.ts` (no publica al conectar, mirar ni desconectar; se corta al caducar), `acciones-del-equipo.spec.ts` (aviso al salir) y `realtime.service.spec.ts` (corta solo las conexiones de soporte de ese operador en esa cuenta) |
| 7 | Otra cuenta y otro operador no heredan | API e2e «el permiso es de ese operador y de esa cuenta» |
| 8 | Estándar de celular | Playwright a 375 px y 1366 px; capturas en `docs/capturas/x5-soporte-acotado/` |
| 9 | Controles limpios | Tabla de arriba |
| 10 | El equipo no entra por la puerta de agencia | `account.guard.entrada.spec.ts` («la puerta de agencia no es para el equipo») y `jwt-auth.guard.audiencia.spec.ts` (la sesión dice que la persona es del equipo aunque no lleve poderes) y `auth.me-agencia.spec.ts` (tampoco se le listan esas cuentas) |
| 11 | Membresía desactivada sin tiempo real | `realtime.gateway.entrada.spec.ts` («una membresía desactivada no abre el tiempo real») |

## Revisión

Nivel de riesgo 2 (`rsc risk`: toca `auth.decorators.ts`). Tres revisores independientes (corrección, seguridad, pruebas): ninguno encontró cómo saltarse el solo lectura ni cómo falsificar un permiso. Lo que señalaron y se corrigió: la sesión de soporte avisaba «desconectado» al cerrarse; la auditoría no mostraba método y ruta; «Salir» tardaba hasta 5 minutos en cortar el tiempo real; cerrar sesión dentro de una cuenta ajena no quitaba el dispositivo de los avisos; y varias pruebas que no demostraban lo que decían.

## Lo que queda dicho, sin corregir

- Al integrar `desarrollo` llegó un ayudante de pruebas (`frontend/e2e/fixtures.ts`, borrar borradores) que para el operador usaba una cuenta ajena y fallaba; se corrigió para que use solo una cuenta propia.
- Ninguna prueba dispara de punta a punta el aviso que lanza la web cuando el servidor responde «solo lectura» (la prueba lanza el aviso a mano).
- Dos consultas (`GET /ayuda/primeros-pasos` y `GET /ai/config`) pueden escribir un dato menor al leerse. Ya pasaba antes de X5 y no cambia nada del cliente que se vea; no se tocó.
- La ficha de contacto a pantalla completa en celular cubre el aviso mientras está abierta, igual que cualquier ventana.
- Una petición con permiso que el servidor rechaza por datos mal escritos queda anotada como escritura (se anota de más, nunca de menos).

## Vuelta atrás

No hay migración. Revertir el PR devuelve el comportamiento anterior; las anotaciones nuevas de auditoría quedan como historial y no estorban.
