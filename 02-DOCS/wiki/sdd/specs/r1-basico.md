---
type: spec
title: Spec — R1 · Ocultar lo que no va en el Básico
description: El plan Básico y la prueba no muestran ni usan las secciones que no incluyen, sin borrar nada.
tags: [sdd, spec, auth, plan-basico]
timestamp: 2026-12-28T00:00:00Z
topic: sdd
slug: r1-basico
status: clarified
branch: feat/r1-basico
---

# Spec — R1 · Ocultar lo que no va en el Básico

> Status: clarified (la persona responsable entregó la tarea y respondió seis preguntas el 2026-12-28, antes de programar) · Inherits: [constitution](../constitution.md) · Seguimiento: [ftd/r1-basico](../../ftd/r1-basico.md)

## Problem & why

El Básico (80.000 COP al mes) y la prueba muestran Embudo, Seguimientos, Flujos, Secuencias, «Cuenta y marca», «API y webhooks» y canales que no se venden en ese plan. Lo encendido sigue enviando aunque se esconda la pantalla.

## Cost of not building it

Se vende un plan que enseña y usa cosas que no incluye.

## The cheapest alternative

Esconder solo el menú. No basta: se llega por dirección, enlaces y avisos, y el servidor seguiría enviando.

## Goals

- En Básico y prueba, lo no incluido no se alcanza por menú, buscador, enlaces, avisos ni dirección.
- Nada de lo oculto envía.
- Todo el código y los datos se conservan; otro plan lo devuelve.

## Non-goals / out of scope

- El ingreso (botón «Correo», publicidad, «Plan Pro» de esa pantalla): es de J1.
- El asistente Redzy: pasa a R3 mientras `feat/redzy-asistente` no esté fusionada.
- `routing.service.ts` (J3). Migraciones: no hay. Borrar datos: no.

## Users & context

- **Cliente en Básico o prueba**: dueño, administrador, gerente y asesor, desde celular o computador.
- **Cliente en otro plan**: nada cambia.

## What the user can do

Usar Resumen, Bandeja, Contactos, Difusiones, Redzy, Informes y Configuración (equipo, canales de WhatsApp con sus plantillas, etiquetas propias y del sistema, auditoría), además de Perfil, soporte y centro de ayuda. Cambiar el nombre del negocio en Perfil (dueño y administrador). Siguen la IA que atiende, su entrenamiento y el asistente Redzy. Un número de WhatsApp y 3 personas (topes que ya existían).

## What result they get

- Menú, «Más», buscador y contadores sin Embudo, Seguimientos, Flujos ni Secuencias; sus direcciones llevan a Resumen.
- Sin etapas de venta en chat, ficha, filtros ni difusiones; Resumen e Informes sin ventas, conversión, meta ni embudo, con contactos nuevos, lo que resolvió la IA y «Lo que detectó la IA»: cuántos clientes marcó con cada etiqueta del sistema en el periodo (así se mide la intención de compra).
- Configuración sin «Embudo», «Cuenta y marca» ni «API y webhooks»; abre en una pestaña visible.
- Sin rastros de seguimientos ni flujos en Resumen, chat, ficha, embudo y programar.
- Canales solo de WhatsApp; el servidor rechaza crear, reconectar o enviar por otro.
- Flujos, secuencias y flujos programados en pausa; llaves de API, webhooks salientes y mensajes del chat web apagados.
- Se quedan: la estrella «En seguimiento», las llamadas entrantes de WhatsApp y «Continuar con Facebook».

## What it must respect

Regla 3 (español), 5 (aprobación humana: toca autenticación), 13 y 14 y el estándar de celular (375 y 1366 px, sin desplazamiento lateral, 44 px). El número de prueba (simulador) sigue funcionando.

## How it proves it

Vitest (`tenancy/version-basica.spec.ts` y las suites del backend) y Playwright `version-basica.spec.ts` a 375 y 1366 px, más las pruebas existentes de las zonas tocadas.

## Behaviour

Un solo interruptor, `tenancy/version-basica.ts`: planes `Básico` y `Demo`. La sesión lleva `accounts[].basico`; la petición, `TenantContext.basico`; los trabajos en segundo plano lo consultan a la base.

## Acceptance criteria

1. Básico y prueba: nada oculto alcanzable por menú, buscador, enlaces, avisos o dirección.
2. Nada oculto envía, incluido lo que iba a mitad de camino.
3. Otros planes no cambian.
4. No se borra código ni datos y no hay migración.
5. 375 y 1366 px cumplen el estándar de celular.
6. Lint, pruebas y build pasan.
7. Antes de fusionar, se cuenta en producción quién usa algo que se frena.

## Assumptions

- Toda cuenta sin otro plan es «Básico».
- La demostración pasa a «Profesional» para conservar las pruebas existentes.

## Points to clarify

- Ninguno abierto.

## Volver del Básico a un plan completo

- Al subir desde Básico o Demo, lo que quedó a medias se cancela: secuencias en curso, flujos en espera, flujos programados ya vencidos y avisos de seguimientos vencidos (la tarea sigue abierta). No sale nada atrasado.
- Secuencias y flujos siguen configurados y atienden lo que pase desde ese momento. Lo programado para más adelante se respeta.
- Prueba: `backend/test/volver-de-plan.e2e-spec.ts`.

## Ajustes de pantalla pedidos al probarlo

- Las plantillas tienen su propia pestaña en Ajustes (`?tab=plantillas`), fuera de Canales.
- En Ajustes → Etiquetas las del sistema llevan chispas, como en el chat; las propias, un punto.
- El menú del computador va por módulos (bloques), sin líneas separadoras; Difusiones está con Bandeja y Contactos.
- El plan se nombra entero («Plan Básico Activo») en el menú del computador y en «Más» del celular. En la prueba sigue «Plan Demo».
