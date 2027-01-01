---
type: feature
title: Chat de prueba como WhatsApp
timestamp: 2026-12-31
branch: fix/ia-chat-de-prueba
---

# Chat de prueba como WhatsApp

**Intención:** el mensaje se quedaba en la caja hasta que el agente contestaba y no se podía probar cómo agrupa varios.

**Alcance:** solo la pantalla del chat de prueba; el servidor no cambia.

- [x] El mensaje aparece al instante y se puede seguir escribiendo.
- [x] Espera el tiempo guardado del agente desde el último mensaje y contesta todos juntos. Prueba: `e2e/ia-agentes.spec.ts`.
- [x] Playwright de IA: 102 pasan, 2 omitidas; tsc, lint y build. Un revisor independiente: un fallo (mensaje sin respuesta tras un error), corregido con prueba.

**Queda fuera:** el chat de prueba no aplica la regla de no repetir archivos ni muestra «escribiendo…».
