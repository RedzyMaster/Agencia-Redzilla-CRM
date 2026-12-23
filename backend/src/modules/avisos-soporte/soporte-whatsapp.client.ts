import { Injectable, Logger } from '@nestjs/common';
import { env } from '../../config/env.js';
import { WhatsAppCloudAdapter } from '../channels/adapters/whatsapp-cloud.adapter.js';

/** Los datos del número de soporte de Redzilla. Viven en variables del servidor, nunca en el código ni en la base. */
export interface ConfigSoporte {
  phoneNumberId: string;
  accessToken: string;
  graphVersion: string;
}

export interface PedidoDePlantilla {
  /** Teléfono del dueño con indicativo (+57…). */
  to: string;
  /** Nombre de la plantilla aprobada por Meta. */
  plantilla: string;
  idioma: string;
  /** Valores de los huecos {{1}}, {{2}}… del cuerpo, en orden. */
  parametros: string[];
}

/** Un fallo ya redactado en español, sin token ni teléfono. `reintentable` dice si vale la pena volver a probar más tarde. */
export class AvisoError extends Error {
  constructor(message: string, readonly reintentable: boolean, readonly intentos = 0) {
    super(message);
    this.name = 'AvisoError';
  }
}

/** Esperas entre intentos: 1 s, 3 s, 9 s. Con el primero son 4 intentos como máximo. */
export const ESPERAS_REINTENTO_MS = [1000, 3000, 9000] as const;
/** Avisos por segundo que se le piden a Meta como máximo. */
const AVISOS_POR_SEGUNDO = 10;
/** Códigos de Meta que son pasajeros: límite de velocidad o servicio caído. El resto es un rechazo definitivo. */
const CODIGOS_PASAJEROS = new Set([1, 2, 4, 17, 80007, 130429, 131016, 131056, 613]);

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Separa los avisos: uno cada `intervaloMs`, para no pasarse del límite de velocidad de Meta. */
export class LimitadorDeVelocidad {
  private proximo = 0;
  constructor(
    private readonly intervaloMs: number,
    private readonly ahora: () => number = Date.now,
    private readonly esperar: (ms: number) => Promise<void> = dormir,
  ) {}

  async esperarTurno() {
    const t = this.ahora();
    const turno = Math.max(t, this.proximo);
    this.proximo = turno + this.intervaloMs;
    if (turno > t) await this.esperar(turno - t);
  }
}

interface Opciones {
  config?: () => ConfigSoporte | null;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  limitador?: LimitadorDeVelocidad;
}

function configDelServidor(): ConfigSoporte | null {
  const e = env();
  if (!e.SOPORTE_WA_PHONE_NUMBER_ID || !e.SOPORTE_WA_ACCESS_TOKEN) return null;
  return { phoneNumberId: e.SOPORTE_WA_PHONE_NUMBER_ID, accessToken: e.SOPORTE_WA_ACCESS_TOKEN, graphVersion: e.META_GRAPH_VERSION };
}

/**
 * P4 · El único camino para enviar una plantilla de WhatsApp desde el número de soporte de Redzilla. No usa los canales de los
 * clientes. Arma el envío con el mismo constructor de mensajes que ya usa el canal de WhatsApp (tipo TEMPLATE).
 */
@Injectable()
export class SoporteWhatsAppClient {
  private readonly logger = new Logger(SoporteWhatsAppClient.name);
  private readonly config: () => ConfigSoporte | null;
  private readonly fetchFn: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly limitador: LimitadorDeVelocidad;

  constructor(opciones: Opciones = {}) {
    this.config = opciones.config ?? configDelServidor;
    this.fetchFn = opciones.fetchFn ?? fetch;
    this.sleep = opciones.sleep ?? dormir;
    this.limitador = opciones.limitador ?? new LimitadorDeVelocidad(Math.ceil(1000 / AVISOS_POR_SEGUNDO));
  }

  /** ¿Está puesto el número de soporte en el servidor? */
  configurado() {
    return this.config() !== null;
  }

  async enviarPlantilla(pedido: PedidoDePlantilla): Promise<{ externalId: string; intentos: number }> {
    const cfg = this.config();
    if (!cfg) throw new AvisoError('El número de soporte de Redzilla está sin configurar en el servidor.', false, 0);

    const cuerpo = WhatsAppCloudAdapter.buildPayload(pedido.to.replace(/^\+/, ''), {
      type: 'TEMPLATE',
      templateName: pedido.plantilla,
      templateLanguage: pedido.idioma,
      templateComponents: pedido.parametros.length ? [{ type: 'body', parameters: pedido.parametros.map((text) => ({ type: 'text', text })) }] : [],
    });
    const url = `https://graph.facebook.com/${cfg.graphVersion}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;

    let ultimo = new AvisoError('Meta no respondió.', true);
    for (let intento = 1; intento <= ESPERAS_REINTENTO_MS.length + 1; intento++) {
      await this.limitador.esperarTurno();
      try {
        return { externalId: await this.una(url, cuerpo, cfg, pedido.to), intentos: intento };
      } catch (e) {
        const err = e instanceof AvisoError ? e : new AvisoError('Meta no respondió.', true);
        ultimo = new AvisoError(err.message, err.reintentable, intento);
        if (!err.reintentable || intento > ESPERAS_REINTENTO_MS.length) break;
        await this.sleep(ESPERAS_REINTENTO_MS[intento - 1]!);
      }
    }
    throw ultimo;
  }

  private async una(url: string, cuerpo: Record<string, unknown>, cfg: ConfigSoporte, telefono: string): Promise<string> {
    const res = await this.fetchFn(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${cfg.accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => {
      // El error original puede repetir la cabecera con el token: no se guarda.
      throw new AvisoError('Meta no respondió.', true);
    });
    const data = (await res.json().catch(() => ({}))) as { messages?: { id?: string }[]; error?: { code?: number; message?: string; error_user_msg?: string } };
    const id = data.messages?.[0]?.id;
    if (res.ok && id) return id;

    const code = data.error?.code;
    const pasajero = res.status >= 500 || res.status === 429 || (code !== undefined && CODIGOS_PASAJEROS.has(code));
    const texto = limpiar(`${data.error?.error_user_msg ?? data.error?.message ?? `respondió ${res.status}`}`, [cfg.accessToken, telefono, telefono.replace(/^\+/, '')]);
    this.logger.warn(`Aviso de soporte rechazado por Meta (HTTP ${res.status}, código ${code ?? '-'}).`);
    throw new AvisoError(`Meta no entregó el aviso: ${texto}${code ? ` (código ${code})` : ''}`, pasajero);
  }
}

/** Texto libre de Meta: sin el token ni el teléfono, en una línea y acotado. */
function limpiar(texto: string, secretos: string[]) {
  let t = texto;
  for (const s of secretos) if (s) t = t.replaceAll(s, '***');
  return t.replace(/\s+/g, ' ').trim().slice(0, 300);
}
