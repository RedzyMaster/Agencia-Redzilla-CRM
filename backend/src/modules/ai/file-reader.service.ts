import { Injectable, Logger } from '@nestjs/common';
import { inflateSync } from 'node:zlib';
import { InboxService } from '../inbox/inbox.service.js';
import { AiBudgetExceededError, AiDailyCapExceededError, AiGatewayService } from './ai-gateway.service.js';
import type { ArchivoParaLeer } from './providers/gemini-reader.js';
import { MARCA_RECORTADO } from './agent.prompts.js';

export type Lectura = { ok: true; text: string } | { ok: false; reason: string };

/** Gemini admite 20 MB por petición y el archivo viaja en base64, que pesa un tercio más. */
const MAX_BYTES = 14 * 1024 * 1024;
/** Lo más que pesa un video de WhatsApp; la petición admite hasta 100 MB. */
const MAX_BYTES_VIDEO = 16 * 1024 * 1024;
const topeDe = (kind: ArchivoParaLeer['kind']) => (kind === 'video' ? MAX_BYTES_VIDEO : MAX_BYTES);
const MAX_SEGUNDOS = 5 * 60;
const MAX_PAGINAS = 20;
const MAX_TEXTO = 6000;
/** Lo que el agente aprende de un archivo puede ser más largo que lo que manda un cliente. */
const MAX_TEXTO_APRENDIDO = 12_000;
/** Audios que no dicen cuánto duran (mp3, aac, wav): 5 MB son unos 5 minutos a la calidad habitual. */
const MAX_BYTES_SIN_DURACION = 5 * 1024 * 1024;

const FORMATO = 'Es un formato que la IA todavía no lee';
const PESADO = 'El archivo pesa demasiado para leerlo';

const ADMITIDOS: Record<string, { kind: ArchivoParaLeer['kind']; tipos: Record<string, string> }> = {
  IMAGE: { kind: 'image', tipos: { 'image/jpeg': 'image/jpeg', 'image/png': 'image/png', 'image/webp': 'image/webp' } },
  DOCUMENT: { kind: 'document', tipos: { 'application/pdf': 'application/pdf' } },
  VIDEO: { kind: 'video', tipos: { 'video/mp4': 'video/mp4', 'video/3gpp': 'video/3gpp' } },
  AUDIO: { kind: 'audio', tipos: { 'audio/ogg': 'audio/ogg', 'audio/mpeg': 'audio/mpeg', 'audio/mp3': 'audio/mp3', 'audio/aac': 'audio/aac', 'audio/wav': 'audio/wav', 'audio/mp4': 'audio/m4a', 'audio/m4a': 'audio/m4a', 'audio/x-m4a': 'audio/m4a', 'audio/x-wav': 'audio/wav' } },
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

/** Topes para contar páginas: un PDF lo manda cualquiera y contarlo no puede frenar el servidor. */
const MAX_DESCOMPRIMIDO = 16 * 1024 * 1024;
const MAX_BLOQUES = 500;

const contarPaginas = (texto: string) => texto.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;

/**
 * Páginas declaradas, a la vista o en los bloques de objetos comprimidos (lo habitual en un PDF moderno). Cada byte se
 * recorre una sola vez. Uno cifrado o dañado da lo que haya a la vista y queda limitado por su peso.
 * `null`: trae demasiado comprimido como para contarlo.
 */
function paginasPdf(data: Uint8Array): number | null {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const texto = b.toString('latin1');
  let paginas = contarPaginas(texto);
  let cupo = MAX_DESCOMPRIMIDO;
  let marca = texto.indexOf('/ObjStm');
  for (let bloques = 0; marca >= 0 && paginas <= MAX_PAGINAS; bloques++) {
    if (bloques === MAX_BLOQUES || cupo <= 0) return null;
    let sigue = marca + 1;
    // El contenido empieza poco después del nombre; no se busca más lejos.
    const cabecera = /stream\r?\n/.exec(texto.slice(marca, marca + 420));
    if (cabecera) {
      const desde = marca + cabecera.index + cabecera[0].length;
      const hasta = texto.indexOf('endstream', desde);
      if (hasta < 0) break;
      try {
        const suelto = inflateSync(b.subarray(desde, hasta), { maxOutputLength: cupo });
        cupo -= suelto.length;
        paginas += contarPaginas(suelto.toString('latin1'));
      } catch (error) {
        // Al primer bloque que no se deja abrir se para: insistir costaría tiempo cada vez.
        if ((error as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE') return null;
        break;
      }
      sigue = hasta;
    }
    marca = texto.indexOf('/ObjStm', sigue);
  }
  return paginas;
}

/** Cómo se llama en el chat un archivo según su tipo. */
export function claseDeArchivo(tipo: string): 'IMAGE' | 'AUDIO' | 'VIDEO' | 'DOCUMENT' {
  if (tipo.startsWith('image/')) return 'IMAGE';
  if (tipo.startsWith('audio/')) return 'AUDIO';
  return tipo.startsWith('video/') ? 'VIDEO' : 'DOCUMENT';
}

/** Cómo se le entrega al lector un archivo de este tipo, o por qué no se puede. */
function reglaPara(clase: string, tipo: string): { kind: ArchivoParaLeer['kind']; mimeType: string } | string {
  const declarado = tipo.split(';')[0].trim().toLowerCase();
  // Una foto enviada «como documento» se lee como foto.
  const regla = ADMITIDOS[clase === 'DOCUMENT' && declarado.startsWith('image/') ? 'IMAGE' : clase];
  const mimeType = regla?.tipos[declarado];
  return mimeType ? { kind: regla.kind, mimeType } : FORMATO;
}

/** Por qué un archivo ya descargado no entra, o nada si se puede leer. */
function motivoContenido({ kind, mimeType, data }: ArchivoParaLeer): string | null {
  if (data.byteLength > topeDe(kind)) return PESADO;
  if (kind === 'video') return (segundosMp4(data) ?? 0) > MAX_SEGUNDOS ? 'El video dura más de 5 minutos' : null;
  if (kind === 'audio') return motivoAudio(mimeType, data);
  if (kind !== 'document') return null;
  const paginas = paginasPdf(data);
  if (paginas === null) return 'El PDF es demasiado complejo para leerlo';
  return paginas > MAX_PAGINAS ? 'El PDF tiene más de 20 páginas' : null;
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

    const regla = reglaPara(a.kind, a.mimeType);
    if (typeof regla === 'string') return nunca(regla);
    if ((a.sizeBytes ?? 0) > topeDe(regla.kind)) return nunca(PESADO);

    let data: Uint8Array;
    try {
      data = await this.inbox.attachmentData(accountId, conversationId, a);
    } catch (err) {
      this.logger.warn(`No se pudo descargar un archivo: ${(err as Error).message}`);
      return { ok: false, reason: 'No se pudo descargar el archivo' };
    }
    const archivo = { ...regla, data };
    const motivo = motivoContenido(archivo);
    if (motivo) return nunca(motivo);

    const leido = await this.pedir({ accountId, conversationId }, archivo);
    if (leido.ok) await this.inbox.saveReading(accountId, a.id, { text: leido.text });
    return leido;
  }

  /** Un archivo que no es de ningún chat (la prueba de un agente): mismas reglas y mismo tope, sin guardar nada. */
  async readLoose(accountId: string, tipo: string, data: Uint8Array, completo = false): Promise<Lectura> {
    const regla = reglaPara(claseDeArchivo(tipo), tipo);
    if (typeof regla === 'string') return { ok: false, reason: regla };
    const archivo = { ...regla, data, ...(completo ? { completo } : {}) };
    const motivo = motivoContenido(archivo);
    return motivo ? { ok: false, reason: motivo } : this.pedir({ accountId }, archivo);
  }

  private async pedir(ctx: { accountId: string; conversationId?: string }, archivo: ArchivoParaLeer): Promise<Lectura> {
    try {
      const leido = (await this.gateway.readFile(ctx, archivo)).trim();
      const tope = archivo.completo ? MAX_TEXTO_APRENDIDO : MAX_TEXTO;
      return { ok: true, text: leido.length > tope ? `${leido.slice(0, tope)}${MARCA_RECORTADO}` : leido };
    } catch (err) {
      if (err instanceof AiDailyCapExceededError) return { ok: false, reason: 'Redzy agotó su tope de hoy' };
      if (err instanceof AiBudgetExceededError) return { ok: false, reason: 'Tope de gasto de IA alcanzado' };
      this.logger.warn(`No se pudo leer un archivo: ${(err as Error).message}`);
      return { ok: false, reason: 'El lector no está disponible ahora' };
    }
  }
}
