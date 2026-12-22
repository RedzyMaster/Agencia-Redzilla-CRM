import { config } from "zod";

// zod intenta compilar sus validadores con `new Function`, que la política de contenido (S6) no permite:
// funcionaría igual, pero el navegador anotaría un bloqueo en cada formulario. Con esto ni lo intenta.
config({ jitless: true });
