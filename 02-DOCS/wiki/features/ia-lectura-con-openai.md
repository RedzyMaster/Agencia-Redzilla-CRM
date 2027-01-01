---
type: feature
title: Audios, fotos y PDF con Gemini u OpenAI
description: Los archivos se entienden conteste la IA que conteste.
tags: [ia]
timestamp: 2026-12-31T00:00:00Z
topic: features
---

# Audios, fotos y PDF con Gemini u OpenAI

## Intención
Antes solo Gemini leía archivos. Ahora también OpenAI, y si uno falla lee el otro.

## Alcance
- Orden: los pasos de la cuenta que saben leer y, detrás, las llaves de la plataforma.
- El video y el audio AAC solo los lee Gemini.
- Pendiente: precios de los modelos de OpenAI (el gasto de las lecturas figura en 0).

## Comprobaciones
- [x] Unitarias 5917, build, lint y e2e de IA.
- [x] Con gpt-4o-mini real: audio WAV, PDF y foto. Falta una nota de voz de WhatsApp (OGG).
- [x] Un revisor independiente.
