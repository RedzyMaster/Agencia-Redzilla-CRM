---
type: verification
title: Verification — ia-entiende-y-actua parte 1 — 2026-12-31
description: Video del cliente y aprender de Word y Excel; resultados de las pruebas.
tags: [sdd, verification]
timestamp: 2026-12-31T16:00:00Z
topic: sdd
slug: ia-entiende-y-actua
---

# Parte 1: video, Word y Excel

## Pruebas
- Servidor: compila; lint sin errores; unitarias 379 archivos / 5756 pasan.
- e2e con base limpia: 89 archivos, 1045 pasan, 8 omitidas y 4 fallan en dos archivos de IA por la propia prueba (un archivo dejado puesto, un conteo viejo y el freno de subidas). Corregidas las pruebas, `test/ia-*` 18 archivos / 160 pasan.
- Web: tsc y compilación bien; lint sin errores (7 avisos que ya estaban).
- Navegador (computador y celular): 259 pasan, 9 omitidas, 4 fallan en `ia-agotada` porque los datos de ejemplo tenían más de 24 h; con datos nuevos, `ia-agotada` e `ia-archivos` 16/16.

## Criterios
- [x] Video dentro del límite: la respuesta usa su contenido — con la IA simulada (lector y prompt). **La lectura real con Gemini no se ha probado.**
- [x] Word o Excel con un precio: el chat de prueba lo recibe — `ia-word-excel.e2e-spec.ts` (Word) y `office-text.spec.ts` (Excel).

## No ejecutado
- Lectura real de video con Gemini: se prueba en la página publicada.
- Word o Excel guardados por Office de verdad: las pruebas usan archivos armados a mano.

## Cómo revertir
Revertir la PR. No hay migración.
