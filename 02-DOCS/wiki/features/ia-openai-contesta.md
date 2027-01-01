---
type: feature
title: La llave de OpenAI del administrador también contesta
description: OpenAI entra en la IA de arranque cuando alguien pone su llave.
tags: [ia]
timestamp: 2027-01-01T00:00:00Z
topic: features
---

# La llave de OpenAI del administrador también contesta

## Alcance
- Orden: Groq, Gemini, OpenAI, OpenRouter. No aparece en la cadena que el cliente ve y guarda.
- El administrador elige gpt-4o-mini o gpt-6-luna. Los PDF se leen con gpt-4o-mini.
- El etiquetado y el resumen de chats que lleva una persona no gastan la llave de pago.
- Pendiente: precios de OpenAI (el gasto figura en 0 y el tope mensual no lo cuenta).

## Comprobaciones
- [x] Unitarias 5930, build, lint y e2e de IA.
- [x] Conversaciones reales con gpt-6-luna. Fallos: la cotización quedó en «Calificado» y no en «Propuesta»; al pedir el catálogo otra vez dijo que lo compartía y no salió.
- [x] Un revisor independiente: corregido un fallo que impedía a los clientes guardar su llave.
