import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { html, Mailer, type SafeHtml } from '@nestjs/mail';
import { env } from '../../config/env.js';

export interface CorreoDeRedzy {
  to: string;
  subject: string;
  /** Párrafos de texto plano. */
  parrafos: string[];
  /** Botón principal y, si hace falta, otro enlace debajo. */
  enlaces?: { texto: string; url: string }[];
  /** Datos con nombre (valor, fecha, referencia): se apilan uno bajo otro, sin tabla, para que se lean bien en el celular. */
  detalle?: { etiqueta: string; valor: string }[];
}

/**
 * Único punto de salida de correos (registro, contraseña y, más adelante, recibos de pago): todos con la misma cara.
 * `send` no hace esperar a quien pide: un fallo del proveedor queda en el registro, sin la dirección ni el enlace.
 */
/** ¿El servidor puede enviar correos? Fuera de producción siempre: van a la carpeta de pruebas. */
export const correoHabilitado = () => env().NODE_ENV !== 'production' || Boolean(env().SMTP_USER && env().SMTP_PASSWORD);

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly mailer: Mailer) {}

  /** En producción hacen falta las credenciales; en desarrollo los correos se escriben a una carpeta. */
  get enabled(): boolean {
    return correoHabilitado();
  }

  assertEnabled() {
    if (!this.enabled) throw new ServiceUnavailableException('Esta opción todavía no está disponible. Escríbenos y te ayudamos.');
  }

  /** Espera al proveedor y, si falla, lanza el error: para quien necesita saber si el correo salió de verdad (el recibo). */
  enviar(correo: CorreoDeRedzy): Promise<void> {
    return this.mailer.send({ to: correo.to, subject: correo.subject, html: String(this.cuerpo(correo)), text: this.texto(correo) }).then(() => undefined);
  }

  send(correo: CorreoDeRedzy): void {
    void this.enviar(correo)
      .catch((e: unknown) => this.logger.error(`No se pudo enviar «${correo.subject}»: ${e instanceof Error ? e.name : 'error'}`));
  }

  private cuerpo({ parrafos, enlaces = [], detalle = [] }: CorreoDeRedzy): SafeHtml {
    const [principal, ...otros] = enlaces;
    // Una sola columna, ancho máximo (nunca fijo) y botón de al menos 44 px de alto: se lee igual a 375 px que a 1366 px.
    return html`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0">
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px 16px;color:#17171a;font-size:16px;line-height:1.5;overflow-wrap:anywhere">
      <p style="font-size:22px;font-weight:800;color:#c81d23;margin:0 0 16px">Redzy</p>
      ${parrafos.map((p) => html`<p>${p}</p>`)}
      ${detalle.length ? html`<div style="margin:16px 0;padding:4px 16px;background:#f4f4f6;border-radius:12px">${detalle.map((d) => html`<p style="margin:12px 0"><span style="display:block;font-size:13px;color:#5b5b66">${d.etiqueta}</span><strong>${d.valor}</strong></p>`)}</div>` : ''}
      ${principal ? html`<p style="margin:24px 0"><a href="${principal.url}" style="background:#c81d23;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;min-height:44px;box-sizing:border-box;border-radius:12px;display:inline-block;text-align:center">${principal.texto}</a></p>` : ''}
      ${otros.map((e) => html`<p><a href="${e.url}" style="color:#c81d23;display:inline-block;padding:10px 0;min-height:44px;box-sizing:border-box">${e.texto}</a></p>`)}
    </div></body></html>`;
  }

  private texto({ parrafos, enlaces = [], detalle = [] }: CorreoDeRedzy): string {
    return [...parrafos, ...detalle.map((d) => `${d.etiqueta}: ${d.valor}`), ...enlaces.map((e) => `${e.texto}: ${e.url}`)].join('\n\n');
  }
}
