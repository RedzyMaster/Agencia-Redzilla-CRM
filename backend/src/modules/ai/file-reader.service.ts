import { Injectable, Logger } from '@nestjs/common';
import { InboxService } from '../inbox/inbox.service.js';
import { AiBudgetExceededError, AiDailyCapExceededError, AiGatewayService } from './ai-gateway.service.js';
import type { ArchivoParaLeer } from './providers/gemini-reader.js';

export type Lectura = { ok: true; text: string } | { ok: false; reason: string };

/** Gemini admite 20 MB por petición y el archivo viaja en base64, que pesa un tercio más. */
const MAX_BYTES = 14 * 1024 * 1024;
const MAX_SEGUNDOS = 5 * 60;
const MAX_PAGINAS = 20;
const MAX_TEXTO = 6000;
/** Audios que no dicen cuánto duran (mp3, aac, wav): 5 MB son unos 5 minutos a la calidad habitual. */
const MAX_BYTES_SIN_DURACION = 5 * 1024 * 1024;

const ADMITIDOS: Record<string, { kind: ArchivoParaLeer['kind']; tipos: Record<string, string> }> = {
  IMAGE: { kind: 'image', tipos: { 'image/jpeg': 'image/jpeg', 'image/png': 'image/png', 'image/webp': 'image/webp' } },
  DOCUMENT: { kind: 'document', tipos: { 'application/pdf': 'application/pdf' } },
  AUDIO: { kind: 'audio', tipos: { 'audio/ogg': 'audio/ogg', 'audio/mpeg': 'audio/mpeg', 'audio/mp3': 'audio/mp3', 'audio/aac': 'audio/aac', 'audio/wav': 'audio/wav', 'audio/mp4': 'audio/m4a', 'audio/m4a': 'audio/m4a' } },
};

/** Duración de un OGG (las notas de voz de WhatsApp): la posición de la última página, en muestras a 48 kHz. */
function segundosOgg(data: Uint8Array): number | null {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const i = b.lastIndexOf('OggS');
  return i < 0 || i + 14 > b.length ? null : Number(b.readBigUInt64LE(i + 6)) / 48_000;
}

/** Duración de un MP4/M4A: la cabecera `mvhd` trae la escala de tiempo y la duración. */
function segundosMp4(data: Uint8Array): number | null {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const i = b.indexOf('mvhd');
  if (i < 0 || i + 36 > b.length) return null;
  const larga = b[i + 4] === 1;
  const escala = b.readUInt32BE(i + (larga ? 24 : 16));
  const duracion = larga ? Number(b.readBigUInt64BE(i + 28)) : b.readUInt32BE(i + 20);
  // 0 o todos los bits en uno significan «no se sabe» (grabaciones por fragmentos).
  const sinDato = duracion === 0 || duracion === (larga ? Number(0xffffffffffffffffn) : 0xffffffff);
  return escala && !sinDato ? duracion / escala : null;
}

/** Por qué un audio no se puede leer por largo, o nada si entra. */
function motivoAudio(mimeType: string, data: Uint8Array): string | null {
  const segundos = mimeType === 'audio/ogg' ? segundosOgg(data) : mimeType === 'audio/m4a' ? segundosMp4(data) : null;
  if (segundos === null) return data.byteLength > MAX_BYTES_SIN_DURACION ? 'El audio pesa demasiado para leerlo' : null;
  return segundos > MAX_SEGUNDOS ? 'El audio dura más de 5 minutos' : null;
}

/** Páginas declaradas a la vista. Un PDF que las guarda comprimidas da 0 y queda limitado solo por su peso. */
function paginasPdf(data: Uint8Array): number {
  return Buffer.from(data).toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;
}

/**
 * Convierte el archivo de un cliente en texto una sola vez. Lo que nunca se podrá leer queda guardado con su motivo;
 * un fallo pasajero (sin cupo, caído) no se guarda, para poder reintentar.
 */
@Injectable()
export class FileReaderService {
  private readonly logger = new Logger(FileReaderService.name);

  constructor(
    private readonly inbox: InboxService,
    private readonly gateway: AiGatewayService,
  ) {}

  async read(accountId: string, conversationId: string, messageId: string): Promise<Lectura> {
    const a = await this.inbox.attachmentForSystem(accountId, conversationId, messageId);
    if (!a) return { ok: false, reason: 'El archivo no está disponible' };
    if (a.readText) return { ok: true, text: a.readText };
    const nunca = async (reason: string): Promise<Lectura> => {
      await this.inbox.saveReading(accountId, a.id, { error: reason });
      return { ok: false, reason };
    };

    const declarado = a.mimeType.split(';')[0].trim().toLowerCase();
    // Una foto enviada «como documento» se lee como foto.
    const regla = ADMITIDOS[a.kind === 'DOCUMENT' && declarado.startsWith('image/') ? 'IMAGE' : a.kind];
    if (!regla) return nunca('La IA todavía no puede ver un video');
    const mimeType = regla.tipos[declarado];
    if (!mimeType) return nunca('Es un formato que la IA todavía no lee');
    if ((a.sizeBytes ?? 0) > MAX_BYTES) return nunca('El archivo pesa demasiado para leerlo');

    let data: Uint8Array;
    try {
      data = await this.inbox.attachmentData(accountId, conversationId, a);
    } catch (err) {
      this.logger.warn(`No se pudo descargar un archivo: ${(err as Error).message}`);
      return { ok: false, reason: 'No se pudo descargar el archivo' };
    }
    if (data.byteLength > MAX_BYTES) return nunca('El archivo pesa demasiado para leerlo');
    const largo = regla.kind === 'audio' ? motivoAudio(mimeType, data) : null;
    if (largo) return nunca(largo);
    if (regla.kind === 'document' && paginasPdf(data) > MAX_PAGINAS) return nunca('El PDF tiene más de 20 páginas');

    try {
      const leido = (await this.gateway.readFile({ accountId, conversationId }, { kind: regla.kind, mimeType, data })).trim();
      const text = leido.length > MAX_TEXTO ? `${leido.slice(0, MAX_TEXTO)} … (recortado)` : leido;
      await this.inbox.saveReading(accountId, a.id, { text });
      return { ok: true, text };
    } catch (err) {
      if (err instanceof AiDailyCapExceededError) return { ok: false, reason: 'Redzy agotó su tope de hoy' };
      if (err instanceof AiBudgetExceededError) return { ok: false, reason: 'Tope de gasto de IA alcanzado' };
      this.logger.warn(`No se pudo leer un archivo: ${(err as Error).message}`);
      return { ok: false, reason: 'El lector no está disponible ahora' };
    }
  }
}
