---
type: feature
title: Preguntas sin guion y envíos sin repetir
timestamp: 2026-12-31
branch: fix/ia-preguntas-y-envios
---

# Preguntas sin guion y envíos sin repetir

**Intención:** en una prueba real el agente pegó «¿En qué ciudad estás?» a respuestas completas y volvió a mandar el catálogo sin que se lo pidieran.

**Alcance:** las instrucciones de precalificación y la repetición de archivos. El primer envío, los datos que se anotan y el paso a un asesor no cambian.

- [x] Los datos a averiguar no son un guion: se preguntan solo cuando vienen al caso. Prueba: `agent.prompts.preguntas.spec.ts`.
- [x] Lo ya enviado solo se repite si el cliente lo vuelve a nombrar o la IA señala la frase con la que lo pide. Prueba: `ia-archivos-para-enviar.e2e-spec.ts`.
- [x] Unit 5892/5892, e2e de IA, reparto y bandeja 292/292, build y lint. Un revisor independiente: 3 hallazgos, corregidos con prueba.

**Con Gemini real (datos ficticios):** la ciudad se preguntó solo para cotizar un envío; «el cat de tareas» envió el catálogo; «no me llegó» lo reenvió. **No se pudo ver** que no lo repita al preguntar otra cosa: el cupo gratuito (20 al día en gemini-3.6-flash) se agotó; eso queda cubierto solo con la IA simulada.

**Siguiente:** prueba real del responsable. Pendiente aparte: el chat de prueba debe mostrar el mensaje al instante y agrupar varios.
