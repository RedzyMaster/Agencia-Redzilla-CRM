# 2026-12-30 — El agente envía archivos y ubicaciones (parte B)

- Rama `feat/ia-envia-archivos`, base `desarrollo`.
- Cada agente tiene hasta 10 cosas para enviar (PDF, JPG, PNG, video, audio, ubicación), cada una con «¿cuándo enviarlo?».
- En Activo envía el texto y después lo elegido (máximo 3). Si algo no sale, el chat pasa a una persona.
- En Con revisión queda en la propuesta; se puede quitar y sale solo si la persona envía la propuesta.
- El chat de prueba muestra lo que enviaría, sin enviar.
- Migración `20270113110000_ia_archivos_para_enviar` (solo agrega columnas y permite vacíos).
- El aviso de privacidad no cambia: a la IA solo le llega el nombre y la frase de cada cosa, como parte de las instrucciones.
