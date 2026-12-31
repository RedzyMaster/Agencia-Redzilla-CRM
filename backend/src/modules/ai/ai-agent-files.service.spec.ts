import { describe, expect, it, vi } from 'vitest';
import { TenantContext } from '../../common/context/tenant-context.js';
import { MARCA_RECORTADO, MAX_TEXTO_DE_ARCHIVOS } from './agent.prompts.js';
import { AiAgentFilesService } from './ai-agent-files.service.js';

function montar(fila: Record<string, unknown> = {}, filas: Record<string, unknown>[] = []) {
  const guardado = { id: 'f1', kind: 'DOCUMENT', mimeType: 'application/pdf', storageRef: 'acc-1/x', status: 'FAILED', ...fila };
  const prisma = {
    aiAgent: { count: vi.fn(async () => 1) },
    aiAgentFile: {
      count: vi.fn(async () => 0),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'f1', ...data })),
      createMany: vi.fn(async () => ({})),
      findFirst: vi.fn(async () => guardado),
      findFirstOrThrow: vi.fn(async () => guardado),
      findUniqueOrThrow: vi.fn(async () => guardado),
      findMany: vi.fn(async () => filas),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  };
  const storage = { read: vi.fn(async () => Buffer.from('%PDF-1.4')), remove: vi.fn() };
  const inbox = { reservarEspacioYGuardar: vi.fn(async () => 'acc-1/x'), liberarEspacio: vi.fn() };
  const reader = { readLoose: vi.fn(async () => ({ ok: true, text: 'x' })) };
  const servicio = new AiAgentFilesService(prisma as never, storage as never, inbox as never, reader as never, { log: vi.fn() } as never, {} as never);
  const como = <T>(fn: () => Promise<T>) => TenantContext.run({ userId: 'u1', accountId: 'acc-1', role: 'OWNER', isPlatformAdmin: false }, fn);
  const subirTexto = (data: Buffer) => como(() => servicio.upload('ag1', { data, mimeType: 'text/plain', fileName: 'a.txt' }));
  const loGuardado = () => (prisma.aiAgentFile.updateMany.mock.calls as unknown as [{ data: { readText?: string } }][]).map((c) => c[0].data.readText).find(Boolean);
  return { servicio, prisma, storage, inbox, reader, como, subirTexto, loGuardado };
}

describe('Archivos del agente: volver a leer, copiar y lo que ve la pantalla', () => {
  it('no vuelve a leer uno que ya está leído', async () => {
    const m = montar({ status: 'READY' });
    await expect(m.como(() => m.servicio.retry('ag1', 'f1'))).rejects.toThrow('ya está leído');
    expect(m.reader.readLoose).not.toHaveBeenCalled();
  });

  it('dos intentos a la vez leen una sola vez', async () => {
    const m = montar();
    let terminar: (v: { ok: boolean; text: string }) => void = () => undefined;
    m.reader.readLoose.mockImplementation(() => new Promise((r) => (terminar = r)));
    const primero = m.como(() => m.servicio.retry('ag1', 'f1'));
    await vi.waitFor(() => expect(m.reader.readLoose).toHaveBeenCalled());
    await expect(m.como(() => m.servicio.retry('ag1', 'f1'))).rejects.toThrow('Ya se está leyendo');
    terminar({ ok: true, text: 'x' });
    await primero;
    expect(m.reader.readLoose).toHaveBeenCalledTimes(1);
  });

  it('la copia de uno a medio leer queda para volver a leerlo', async () => {
    const m = montar({}, [{ id: 'f1', agentId: 'ag1', status: 'READING', readError: null }]);
    await m.como(() => m.servicio.copy('acc-1', 'ag1', 'ag2'));
    expect(m.prisma.aiAgentFile.createMany).toHaveBeenCalledWith({ data: [{ agentId: 'ag2', status: 'FAILED', readError: 'No se terminó de leer' }] });
  });

  it('un texto guardado en ANSI conserva las tildes', async () => {
    const m = montar({ kind: 'TEXT', mimeType: 'text/plain' });
    await m.subirTexto(Buffer.from('Abierto el Sábado', 'latin1'));
    expect(m.loGuardado()).toBe('Abierto el Sábado');
  });

  it('un texto muy largo se guarda recortado y con la marca, para poder avisarlo', async () => {
    const m = montar({ kind: 'TEXT', mimeType: 'text/plain' });
    await m.subirTexto(Buffer.from('a'.repeat(20_000)));
    expect(m.loGuardado()).toBe(`${'a'.repeat(12_000)}${MARCA_RECORTADO}`);
  });

  it('mientras se sube y se lee no se puede pedir otra lectura', async () => {
    const m = montar();
    let terminar: (v: { ok: boolean; text: string }) => void = () => undefined;
    m.reader.readLoose.mockImplementation(() => new Promise((r) => (terminar = r)));
    const subida = m.como(() => m.servicio.upload('ag1', { data: Buffer.from('%PDF-1.4'), mimeType: 'application/pdf', fileName: 'a.pdf' }));
    await vi.waitFor(() => expect(m.reader.readLoose).toHaveBeenCalled());
    await expect(m.como(() => m.servicio.retry('ag1', 'f1'))).rejects.toThrow('Ya se está leyendo');
    terminar({ ok: true, text: 'x' });
    await subida;
    // Terminada la subida el archivo queda libre.
    m.reader.readLoose.mockResolvedValue({ ok: true, text: 'x' });
    await m.como(() => m.servicio.retry('ag1', 'f1'));
    await m.como(() => m.servicio.retry('ag1', 'f1'));
    expect(m.reader.readLoose).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['audio/ogg', 'audio/ogg', Buffer.from('OggS....')],
    ['audio/mpeg', 'audio/mpeg', Buffer.from('ID3.....')],
    ['audio/mp4', 'audio/mp4', Buffer.from('....ftypM4A ')],
    ['audio/aac', 'audio/aac', Buffer.from([0xff, 0xf1, 0, 0])],
    ['audio/x-m4a', 'audio/mp4', Buffer.from('....ftypM4A ')],
    ['audio/mp3', 'audio/mpeg', Buffer.from('ID3.....')],
    ['image/jpeg', 'image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
  ])('admite %s y se lo manda al lector como %s', async (declarado, tipo, data) => {
    const m = montar({ kind: tipo.startsWith('audio') ? 'AUDIO' : 'IMAGE', mimeType: tipo });
    await m.como(() => m.servicio.upload('ag1', { data, mimeType: declarado, fileName: 'a' }));
    expect(m.reader.readLoose).toHaveBeenCalledWith('acc-1', tipo, data, true);
  });

  it('si no se puede leer, guarda el motivo que dio el lector', async () => {
    const m = montar();
    m.reader.readLoose.mockResolvedValue({ ok: false, reason: 'Redzy agotó su tope de hoy' } as never);
    await m.como(() => m.servicio.retry('ag1', 'f1'));
    expect(m.prisma.aiAgentFile.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'FAILED', readText: null, readError: 'Redzy agotó su tope de hoy' } }));
  });

  it('el espacio apartado para subir se devuelve, salga bien o mal', async () => {
    const m = montar();
    const subir = () => m.como(() => m.servicio.upload('ag1', { data: Buffer.from('%PDF-1.4'), mimeType: 'application/pdf', fileName: 'a.pdf' }));
    await subir();
    m.prisma.aiAgentFile.create.mockRejectedValueOnce(new Error('cae la base'));
    await expect(subir()).rejects.toThrow('cae la base');
    expect(m.inbox.liberarEspacio.mock.calls).toEqual([['acc-1', 8], ['acc-1', 8]]);
    expect(m.storage.remove).toHaveBeenCalledWith('acc-1', 'acc-1/x');
  });

  it('un texto de solo espacios no cuenta como leído', async () => {
    const m = montar({ kind: 'TEXT', mimeType: 'text/plain' });
    await m.subirTexto(Buffer.from('   \n  '));
    expect(m.prisma.aiAgentFile.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { status: 'FAILED', readText: null, readError: 'El archivo está vacío' } }));
  });

  it('la lista los ordena igual que las instrucciones: del más antiguo al más nuevo', async () => {
    const m = montar();
    await m.como(() => m.servicio.list('ag1'));
    expect(m.prisma.aiAgentFile.findMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }));
  });

  it('quita el carácter nulo, que la base no admite', async () => {
    const m = montar({ kind: 'TEXT', mimeType: 'text/plain' });
    await m.subirTexto(Buffer.from(`${'a'.repeat(2000)}\0b`));
    expect(m.loGuardado()).toBe(`${'a'.repeat(2000)}b`);
  });

  it('la lista dice qué no cabe y no manda el texto leído al navegador', async () => {
    const fila = (id: string, readText: string) => ({ id, status: 'READY', readText });
    const m = montar({}, [fila('largo', `a${MARCA_RECORTADO}`), fila('justo', 'a'.repeat(MAX_TEXTO_DE_ARCHIVOS - 1 - MARCA_RECORTADO.length)), fila('fuera', 'b')]);
    const lista = await m.como(() => m.servicio.list('ag1'));
    expect(lista.map((f) => f.left)).toEqual(['CUT', null, 'OUT']);
    expect(lista.every((f) => !('readText' in f))).toBe(true);
  });
});
