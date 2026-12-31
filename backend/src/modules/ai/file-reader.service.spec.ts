import { deflateSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { FileReaderService } from './file-reader.service.js';
import { AiBudgetExceededError, AiDailyCapExceededError, AiUnavailableError } from './ai-gateway.service.js';

type Adjunto = { id: string; kind: string; mimeType: string; sizeBytes: number | null; readText: string | null; readError: string | null };
const adjunto = (a: Partial<Adjunto> = {}): Adjunto => ({ id: 'a1', kind: 'AUDIO', mimeType: 'audio/ogg; codecs=opus', sizeBytes: 100, readText: null, readError: null, ...a });

/** Cabecera mínima de una página OGG con la posición final (muestras a 48 kHz), que es lo que mide la duración. */
function ogg(segundos: number) {
  const b = Buffer.alloc(64);
  b.write('OggS', 0);
  b.writeBigUInt64LE(BigInt(segundos * 48_000), 6);
  return new Uint8Array(b);
}
/** Un MP4 con solo la cabecera que dice cuánto dura (átomo mvhd, escala de 1000). */
function mp4(segundos: number) {
  const b = Buffer.alloc(40);
  b.write('mvhd', 4);
  b.writeUInt32BE(1000, 20);
  b.writeUInt32BE(segundos * 1000, 24);
  return new Uint8Array(b);
}
const pdf = (paginas: number) => new TextEncoder().encode(`%PDF-1.7\n${'<< /Type /Page >>\n'.repeat(paginas)}<< /Type /Pages >>`);

function montar(a: Adjunto, data: Uint8Array = ogg(8), readFile: () => Promise<string> = async () => ' ¿Hasta qué hora atienden? ') {
  const inbox = { attachmentForSystem: vi.fn(async () => a), attachmentData: vi.fn(async () => data), saveReading: vi.fn(async () => {}) };
  const gateway = { readFile: vi.fn(readFile) };
  const reader = new FileReaderService(inbox as never, gateway as never);
  return { inbox, gateway, leer: () => reader.read('acc-1', 'c1', 'm1') };
}

describe('Lector de archivos del cliente', () => {
  it('transcribe un audio de WhatsApp y lo guarda para no volver a enviarlo', async () => {
    const { leer, gateway, inbox } = montar(adjunto());
    expect(await leer()).toEqual({ ok: true, text: '¿Hasta qué hora atienden?' });
    expect(gateway.readFile).toHaveBeenCalledWith({ accountId: 'acc-1', conversationId: 'c1' }, expect.objectContaining({ kind: 'audio', mimeType: 'audio/ogg' }));
    expect(inbox.saveReading).toHaveBeenCalledWith('acc-1', 'a1', { text: '¿Hasta qué hora atienden?' });
  });

  it('un video de 15 MB sí entra, aunque pase del tope de los demás', async () => {
    const { leer } = montar(adjunto({ kind: 'VIDEO', mimeType: 'video/mp4', sizeBytes: 15 * 1024 * 1024 }), mp4(30));
    expect((await leer()).ok).toBe(true);
  });

  it('lo ya leído no se vuelve a enviar', async () => {
    const { leer, gateway } = montar(adjunto({ readText: 'hola' }));
    expect(await leer()).toEqual({ ok: true, text: 'hola' });
    expect(gateway.readFile).not.toHaveBeenCalled();
  });

  it.each([
    ['IMAGE', 'image/jpeg', 'image', 'image/jpeg'],
    ['DOCUMENT', 'application/pdf', 'document', 'application/pdf'],
    ['AUDIO', 'audio/mp4', 'audio', 'audio/m4a'],
    ['VIDEO', 'video/mp4', 'video', 'video/mp4'],
    ['VIDEO', 'video/3gpp', 'video', 'video/3gpp'],
  ])('envía %s %s como %s', async (kind, mimeType, tipo, enviado) => {
    const { leer, gateway } = montar(adjunto({ kind, mimeType }), pdf(1));
    expect((await leer()).ok).toBe(true);
    expect(gateway.readFile).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ kind: tipo, mimeType: enviado }));
  });

  it.each([
    ['un video en un formato que no es de WhatsApp', adjunto({ kind: 'VIDEO', mimeType: 'video/x-matroska' }), ogg(1), /formato/],
    ['un video de más de 16 MB', adjunto({ kind: 'VIDEO', mimeType: 'video/mp4', sizeBytes: 17 * 1024 * 1024 }), ogg(1), /pesa demasiado/],
    ['un video de más de 5 minutos', adjunto({ kind: 'VIDEO', mimeType: 'video/mp4' }), mp4(301), /5 minutos/],
    ['un Word', adjunto({ kind: 'DOCUMENT', mimeType: 'application/msword' }), ogg(1), /formato/],
    ['un archivo enorme', adjunto({ sizeBytes: 15 * 1024 * 1024 }), ogg(1), /pesa demasiado/],
    ['un audio de más de 5 minutos', adjunto(), ogg(301), /5 minutos/],
    ['un PDF de más de 20 páginas', adjunto({ kind: 'DOCUMENT', mimeType: 'application/pdf' }), pdf(21), /20 páginas/],
  ])('no envía %s y explica por qué', async (_caso, a, data, motivo) => {
    const { leer, gateway, inbox } = montar(a, data);
    const r = await leer();
    expect(r).toMatchObject({ ok: false, reason: expect.stringMatching(motivo) });
    expect(gateway.readFile).not.toHaveBeenCalled();
    expect(inbox.saveReading).toHaveBeenCalledWith('acc-1', 'a1', { error: (r as { reason: string }).reason });
  });

  it.each([
    [new AiDailyCapExceededError(['tope']), /tope de hoy/],
    [new AiBudgetExceededError(), /gasto/],
    [new AiUnavailableError(['caída']), /no está disponible/],
  ])('si la IA no puede ahora, no guarda el fallo para poder reintentar', async (error, motivo) => {
    const { leer, inbox } = montar(adjunto(), ogg(3), async () => Promise.reject(error));
    expect(await leer()).toMatchObject({ ok: false, reason: expect.stringMatching(motivo) });
    expect(inbox.saveReading).not.toHaveBeenCalled();
  });

  it('si el archivo no se puede descargar, lo dice sin romper el turno', async () => {
    const m = montar(adjunto());
    m.inbox.attachmentData.mockRejectedValueOnce(new Error('enlace vencido'));
    expect(await m.leer()).toMatchObject({ ok: false, reason: expect.stringMatching(/descargar/) });
  });
});

describe('Lector de archivos: límites', () => {
  it.each([
    ['un audio de 5 minutos justos', adjunto(), ogg(300)],
    ['un m4a de 4 minutos', adjunto({ mimeType: 'audio/mp4' }), mp4(240)],
    ['un PDF de 20 páginas justas', adjunto({ kind: 'DOCUMENT', mimeType: 'application/pdf' }), pdf(20)],
    ['una foto enviada como documento', adjunto({ kind: 'DOCUMENT', mimeType: 'image/jpeg' }), new Uint8Array([1])],
  ])('lee %s', async (_caso, a, data) => {
    expect((await montar(a, data).leer()).ok).toBe(true);
  });

  it.each([
    ['un m4a de 20 minutos', adjunto({ mimeType: 'audio/mp4' }), mp4(1200), /5 minutos/],
    ['un mp3 demasiado largo por su peso', adjunto({ mimeType: 'audio/mpeg', sizeBytes: null }), new Uint8Array(6 * 1024 * 1024), /pesa demasiado/],
    ['un m4a pesado que no dice cuánto dura', adjunto({ mimeType: 'audio/mp4', sizeBytes: null }), (() => { const b = new Uint8Array(6 * 1024 * 1024); b.set(mp4(0)); return b; })(), /pesa demasiado/],
    ['un archivo sin tamaño declarado que pesa demasiado', adjunto({ kind: 'IMAGE', mimeType: 'image/png', sizeBytes: null }), new Uint8Array(15 * 1024 * 1024), /pesa demasiado/],
  ])('no envía %s', async (_caso, a, data, motivo) => {
    const m = montar(a, data);
    expect(await m.leer()).toMatchObject({ ok: false, reason: expect.stringMatching(motivo) });
    expect(m.gateway.readFile).not.toHaveBeenCalled();
  });

  it('avisa cuando lo leído se recortó', async () => {
    const r = await montar(adjunto(), ogg(3), async () => 'a'.repeat(7000)).leer();
    expect((r as { text: string }).text).toMatch(/^a{6000} … \(recortado\)$/);
  });
});

describe('PDF trucado o con varios bloques', () => {
  const doc = adjunto({ kind: 'DOCUMENT', mimeType: 'application/pdf' });
  const bloque = (contenido: Buffer) => Buffer.concat([Buffer.from('1 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\n'), contenido, Buffer.from('\nendstream endobj\n')]);
  const pdfDe = (...partes: Buffer[]) => new Uint8Array(Buffer.concat([Buffer.from('%PDF-1.7\n'), ...partes]));
  const paginas = (n: number) => bloque(deflateSync('<< /Type /Page >>\n'.repeat(n)));
  const complejo = { ok: false, reason: 'El PDF es demasiado complejo para leerlo' };

  it('las páginas de varios bloques se suman', async () => {
    expect(await montar(doc, pdfDe(paginas(11), paginas(11))).leer()).toEqual({ ok: false, reason: 'El PDF tiene más de 20 páginas' });
  });

  it('un bloque que al abrirse es desmesurado no se lee', async () => {
    const bomba = bloque(deflateSync(Buffer.alloc(17 * 1024 * 1024, 32)));
    const { leer, gateway } = montar(doc, pdfDe(bomba, bomba, bomba));
    expect(await leer()).toEqual(complejo);
    expect(gateway.readFile).not.toHaveBeenCalled();
  });

  it('varios bloques que juntos pasan el tope tampoco', async () => {
    const grande = bloque(deflateSync(Buffer.alloc(9 * 1024 * 1024, 32)));
    expect(await montar(doc, pdfDe(grande, grande)).leer()).toEqual(complejo);
  });

  it('miles de cabeceras con un solo final no frenan el servidor', async () => {
    const trampa = pdfDe(Buffer.from('/Type/ObjStm stream\n'.repeat(200_000) + 'endstream'));
    const antes = Date.now();
    await montar(doc, trampa).leer();
    expect(Date.now() - antes).toBeLessThan(2000);
  });

  it('demasiados bloques no se recorren', async () => {
    expect(await montar(doc, pdfDe(...Array.from({ length: 501 }, () => paginas(0)))).leer()).toEqual(complejo);
  });
});

describe('PDF con las páginas comprimidas', () => {
  const comprimido = (paginas: number) =>
    new Uint8Array(Buffer.concat([Buffer.from('%PDF-1.7\n1 0 obj << /Type /ObjStm /Filter /FlateDecode >>\nstream\n'), deflateSync('<< /Type /Page >>\n'.repeat(paginas)), Buffer.from('\nendstream endobj\n')]));
  const doc = adjunto({ kind: 'DOCUMENT', mimeType: 'application/pdf' });

  it('más de 20 no se manda a leer', async () => {
    const { leer, gateway } = montar(doc, comprimido(21));
    expect(await leer()).toEqual({ ok: false, reason: 'El PDF tiene más de 20 páginas' });
    expect(gateway.readFile).not.toHaveBeenCalled();
  });

  it('20 sí se lee', async () => {
    const { leer, gateway } = montar(doc, comprimido(20));
    expect((await leer()).ok).toBe(true);
    expect(gateway.readFile).toHaveBeenCalledTimes(1);
  });
});
