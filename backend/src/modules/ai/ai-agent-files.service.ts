import { BadRequestException, Injectable, Logger, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { AuditService } from '../audit/audit.service.js';
import { validarContenido, validarSubida } from '../inbox/attachment-rules.js';
import { cabida, MARCA_RECORTADO } from './agent.prompts.js';
import { EXCEL, OfficeDemasiado, textoDeOffice, WORD } from './office-text.js';
import { ColaDeLecturas, DescargaDePaginas, direccionWeb, esInterna, leerSitio, MAX_PAGINAS, type PaginaLeida } from './web-site.js';
import { InboxService } from '../inbox/inbox.service.js';
import { MediaStorageService } from '../inbox/media-storage.service.js';
import { UploadGate } from '../inbox/upload-gate.js';
import { FileReaderService, type Lectura } from './file-reader.service.js';

export const MAX_ARCHIVOS = 10;
/** El mismo tope que el lector: más grande no se le puede entregar. */
export const MAX_BYTES_ARCHIVO = 14 * 1024 * 1024;
const MAX_TEXTO_PLANO = 12_000;
export const NO_APRENDE = 'La IA aprende de PDF, Word (.docx), Excel (.xlsx), fotos (JPG o PNG), audios y texto';
export const NO_SE_ENVIA = 'La IA puede enviar PDF, fotos (JPG o PNG), videos (MP4 o 3GP) y audios';
export const USOS = ['KNOWLEDGE', 'SEND'] as const;
export type Uso = (typeof USOS)[number];
export const MAX_CUANDO = 300;
/** Cuántos sitios se leen a la vez en este servidor. */
const lecturas = new ColaDeLecturas(3);
export interface Web {
  todo: boolean;
  urls: string[];
  paginas: PaginaLeida[];
}

const PARA_ENVIAR = new Set(['application/pdf', 'image/jpeg', 'image/png', 'video/mp4', 'video/3gpp', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/amr']);
const frase = (t?: string) => t?.trim().slice(0, MAX_CUANDO) || null;

const CLASES: Record<string, string> = {
  'application/pdf': 'DOCUMENT',
  'image/jpeg': 'IMAGE',
  'image/png': 'IMAGE',
  'audio/ogg': 'AUDIO',
  'audio/mpeg': 'AUDIO',
  'audio/mp4': 'AUDIO',
  'audio/aac': 'AUDIO',
  'text/plain': 'TEXT',
  [WORD]: 'DOCUMENT',
  [EXCEL]: 'DOCUMENT',
};
/** Nombres que algunos navegadores dan al mismo tipo. */
const ALIAS: Record<string, string> = { 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/mp3': 'audio/mpeg' };
export const tipoDeConocimiento = (declarado: string) => {
  const tipo = declarado.split(';')[0].trim().toLowerCase();
  return ALIAS[tipo] ?? tipo;
};

const VISIBLE = { id: true, use: true, name: true, kind: true, whenToSend: true, lat: true, lng: true, address: true, sizeBytes: true, status: true, readError: true, web: true, createdAt: true } as const;

function leerTexto(data: Uint8Array): Lectura {
  let crudo: string;
  try {
    crudo = new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    // Un .txt guardado «en ANSI» desde Windows.
    crudo = new TextDecoder('windows-1252').decode(data);
  }
  return aprendido(crudo);
}

function leerOffice(mimeType: string, data: Uint8Array): Lectura {
  try {
    return aprendido(textoDeOffice(mimeType, data));
  } catch (e) {
    if (e instanceof OfficeDemasiado) return { ok: false, reason: 'Tiene demasiado contenido: súbelo en partes más pequeñas' };
    return { ok: false, reason: 'No se pudo abrir: guárdalo de nuevo como .docx o .xlsx, sin contraseña' };
  }
}

function aprendido(crudo: string): Lectura {
  // La base no admite el carácter nulo.
  const texto = crudo.replace(/\0/g, '').trim();
  if (!texto) return { ok: false, reason: 'El archivo está vacío' };
  return { ok: true, text: texto.length > MAX_TEXTO_PLANO ? `${texto.slice(0, MAX_TEXTO_PLANO)}${MARCA_RECORTADO}` : texto };
}

/** Lo que cada agente sabe y puede enviar. Todo va filtrado por la cuenta activa y por el agente. */
@Injectable()
export class AiAgentFilesService {
  private readonly logger = new Logger(AiAgentFilesService.name);
  private readonly turnos = new UploadGate();
  /** Los que se están leyendo ahora mismo en este servidor: no se leen dos veces a la vez. */
  private readonly leyendo = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageService,
    private readonly inbox: InboxService,
    private readonly reader: FileReaderService,
    private readonly audit: AuditService,
    private readonly paginas: DescargaDePaginas,
  ) {}

  private async cuentaDelAgente(agentId: string) {
    const { accountId } = TenantContext.current();
    if (!(await this.prisma.aiAgent.count({ where: { id: agentId, accountId } }))) throw new NotFoundException('Agente no encontrado');
    return accountId;
  }

  private async fila(accountId: string, agentId: string, id: string) {
    const fila = await this.prisma.aiAgentFile.findFirst({ where: { id, agentId, accountId } });
    if (!fila) throw new NotFoundException('Ese archivo ya no está');
    return fila;
  }

  async list(agentId: string) {
    const accountId = await this.cuentaDelAgente(agentId);
    // Antes de consultar: uno que termine justo entre medias no se confunde con uno abandonado.
    const enCurso = new Set(this.leyendo);
    const filas = await this.prisma.aiAgentFile.findMany({ where: { accountId, agentId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { ...VISIBLE, readText: true } });
    // Mientras un sitio se vuelve a leer, el agente sigue sabiendo lo de antes.
    const queda = cabida(filas.map((f) => ((f.status === 'READY' || f.kind === 'WEB') && f.use !== 'SEND' ? f.readText : null)));
    // `left`: cuánto se queda fuera de lo que la IA recibe, para decirlo en la pantalla.
    return filas.map(({ readText, ...f }, i) => ({
      ...f,
      // Un sitio «leyendo» que nadie está leyendo es que el servidor se reinició a medias.
      ...(f.kind === 'WEB' && f.status === 'READING' && !enCurso.has(f.id) && !this.leyendo.has(f.id) ? { status: readText ? 'READY' : 'FAILED', readError: 'No se terminó de leer: vuelve a leerlo' } : {}),
      left: queda[i],
    }));
  }

  /** Guarda el archivo en disco y su fila, sin pasar de 10 por uso ni del espacio de la cuenta. */
  private guardar(accountId: string, agentId: string, use: Uso, data: Uint8Array, fila: { kind: string; name: string; mimeType: string; status: string; whenToSend?: string | null }) {
    return this.conCupo(accountId, agentId, use, async () => {
      const storageRef = await this.inbox.reservarEspacioYGuardar(accountId, data);
      try {
        return await this.prisma.aiAgentFile.create({ data: { accountId, agentId, use, ...fila, sizeBytes: data.byteLength, storageRef } });
      } catch (e) {
        await this.storage.remove(accountId, storageRef);
        throw e;
      } finally {
        this.inbox.liberarEspacio(accountId, data.byteLength);
      }
    }, fila.name);
  }

  /** Un archivo sale al cliente con este nombre: sin signos que habría que quitarle a escondidas. */
  private nombreSinSignos(name: string) {
    if (/[<>:"|?*\\/]/.test(name)) throw new BadRequestException('El nombre no puede llevar / \\ : ? * " < > |');
  }

  /** En las instrucciones se nombra cada cosa para enviar: dos con el mismo nombre no se distinguirían. */
  private async nombreLibre(accountId: string, agentId: string, name: string, salvo?: string) {
    const otro = await this.prisma.aiAgentFile.findFirst({ where: { accountId, agentId, use: 'SEND', name: { equals: name.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }, ...(salvo ? { id: { not: salvo } } : {}) }, select: { id: true } });
    if (otro) throw new BadRequestException(`Ya hay algo para enviar con ese nombre: «${name}»`);
  }

  private conCupo<T>(accountId: string, agentId: string, use: Uso, crear: () => Promise<T>, nombre?: string): Promise<T> {
    return this.turnos.exclusive(`archivos:${agentId}`, async () => {
      if (use === 'SEND' && nombre) await this.nombreLibre(accountId, agentId, nombre);
      if ((await this.prisma.aiAgentFile.count({ where: { accountId, agentId, use } })) >= MAX_ARCHIVOS) {
        throw new BadRequestException(use === 'SEND' ? `Cada agente puede tener hasta ${MAX_ARCHIVOS} cosas para enviar` : `Cada agente admite hasta ${MAX_ARCHIVOS} archivos`);
      }
      return crear();
    });
  }

  /** Un archivo que el agente podrá mandar a los clientes: no se lee, se guarda tal cual con los topes de envío. */
  async uploadToSend(agentId: string, input: { data: Uint8Array; mimeType: string; fileName?: string; whenToSend?: string }) {
    const accountId = await this.cuentaDelAgente(agentId);
    const tipo = tipoDeConocimiento(input.mimeType);
    if (!PARA_ENVIAR.has(tipo)) throw new BadRequestException(NO_SE_ENVIA);
    if (input.fileName) this.nombreSinSignos(input.fileName);
    const archivo = validarSubida({ mimeType: tipo, fileName: input.fileName, data: input.data });
    const fila = await this.guardar(accountId, agentId, 'SEND', input.data, { kind: archivo.kind, name: archivo.fileName, mimeType: tipo, status: 'READY', whenToSend: frase(input.whenToSend) });
    await this.audit.log('ai.agent.file.added', 'AiAgent', agentId, { fileId: fila.id, kind: archivo.kind });
    return this.prisma.aiAgentFile.findFirst({ where: { id: fila.id, accountId }, select: VISIBLE });
  }

  async addLocation(agentId: string, input: { name: string; lat: number; lng: number; address?: string; whenToSend?: string }) {
    const accountId = await this.cuentaDelAgente(agentId);
    const fila = await this.conCupo(accountId, agentId, 'SEND', () =>
      this.prisma.aiAgentFile.create({
        data: { accountId, agentId, use: 'SEND', kind: 'LOCATION', name: input.name.trim(), status: 'READY', lat: input.lat, lng: input.lng, address: input.address?.trim() || null, whenToSend: frase(input.whenToSend) },
        select: VISIBLE,
      }),
      input.name.trim(),
    );
    await this.audit.log('ai.agent.file.added', 'AiAgent', agentId, { fileId: fila.id, kind: 'LOCATION' });
    return fila;
  }

  /** Cambia el nombre o la frase «cuándo enviarlo». */
  async edit(agentId: string, id: string, input: { name?: string; whenToSend?: string }) {
    const accountId = await this.cuentaDelAgente(agentId);
    const actual = await this.fila(accountId, agentId, id);
    const name = input.name?.trim();
    if (name && actual.use === 'SEND' && actual.kind !== 'LOCATION') this.nombreSinSignos(name);
    await this.turnos.exclusive(`archivos:${agentId}`, async () => {
      if (name && actual.use === 'SEND') await this.nombreLibre(accountId, agentId, name, id);
      await this.prisma.aiAgentFile.updateMany({
        where: { id, accountId },
        data: { ...(name ? { name } : {}), ...(input.whenToSend === undefined ? {} : { whenToSend: frase(input.whenToSend) }) },
      });
    });
    return this.prisma.aiAgentFile.findFirst({ where: { id, accountId }, select: VISIBLE });
  }

  async upload(agentId: string, input: { data: Uint8Array; mimeType: string; fileName?: string }) {
    const accountId = await this.cuentaDelAgente(agentId);
    const tipo = tipoDeConocimiento(input.mimeType);
    const kind = CLASES[tipo];
    if (!kind) throw new BadRequestException(NO_APRENDE);
    if (input.data.byteLength > MAX_BYTES_ARCHIVO) throw new PayloadTooLargeException('El archivo pesa demasiado: el máximo es 14 MB');
    const archivo = validarContenido(tipo, input.data, input.fileName);

    const fila = await this.guardar(accountId, agentId, 'KNOWLEDGE', input.data, { kind, name: archivo.fileName, mimeType: tipo, status: 'READING' });
    this.leyendo.add(fila.id);
    try {
      await this.audit.log('ai.agent.file.added', 'AiAgent', agentId, { fileId: fila.id, kind });
  return await this.leer(accountId, { id: fila.id, kind, mimeType: tipo }, input.data);
    } finally {
      this.leyendo.delete(fila.id);
    }
  }

  /**
   * Un sitio web del que el agente aprende. Responde enseguida («leyendo») y lee por detrás: treinta páginas
   * pueden tardar más de lo que aguanta una petición.
   */
  async addSite(agentId: string, input: { urls: string[]; todo: boolean }) {
    const accountId = await this.cuentaDelAgente(agentId);
    const direcciones = input.urls.filter((u) => u.trim()).map((u) => {
      const url = direccionWeb(u);
      if (!url) throw new BadRequestException(`Esa dirección no sirve: ${u.trim().slice(0, 100)}`);
      if (esInterna(url)) throw new BadRequestException('Esa dirección es interna y no se puede visitar');
      return url;
    });
    const unicas = [...new Map(direcciones.map((u) => [u.toString(), u])).values()].slice(0, input.todo ? 1 : MAX_PAGINAS);
    if (!unicas.length) throw new BadRequestException('Escribe la dirección de la página');
    const web: Web = { todo: input.todo, urls: unicas.map(String), paginas: [] };
    const nombre = `${unicas[0].hostname}${unicas[0].pathname === '/' ? '' : unicas[0].pathname}`.slice(0, 120);
    const fila = await this.conCupo(accountId, agentId, 'KNOWLEDGE', () =>
      this.prisma.aiAgentFile.create({ data: { accountId, agentId, use: 'KNOWLEDGE', kind: 'WEB', name: nombre, status: 'READING', web: web as object }, select: VISIBLE }),
    );
    await this.audit.log('ai.agent.file.added', 'AiAgent', agentId, { fileId: fila.id, kind: 'WEB' });
    this.leerEnSegundoPlano(accountId, fila.id, web);
    return fila;
  }

  private leerEnSegundoPlano(accountId: string, id: string, web: Web) {
    this.leyendo.add(id);
    void lecturas
      .turno(accountId, async () => {
        const sitio = await leerSitio(this.paginas, web.urls.map((u) => new URL(u)), web.todo);
        const algo = !!sitio.texto;
        // Si al volver a leerlo la página está caída, se conserva lo que ya sabía.
        const antes = algo ? null : await this.prisma.aiAgentFile.findFirst({ where: { id, accountId }, select: { readText: true } });
        const motivo = sitio.paginas.find((p) => p.motivo)?.motivo ?? 'No se encontró texto que leer';
        // `updateMany`: si mientras tanto lo quitaron, no pasa nada.
        await this.prisma.aiAgentFile.updateMany({
          where: { id, accountId },
          data: {
            status: algo || antes?.readText ? 'READY' : 'FAILED',
            ...(algo ? { readText: sitio.texto.replace(/\0/g, '') } : {}),
            readError: algo ? null : antes?.readText ? `No se pudo volver a leer (${motivo}): sigue con lo de antes` : motivo,
            web: { ...web, paginas: sitio.paginas } as object,
          },
        });
      })
      .catch(async (e: unknown) => {
        this.logger.warn(`No se pudo leer el sitio ${id}: ${(e as Error).message}`);
        await this.prisma.aiAgentFile.updateMany({ where: { id, accountId }, data: { status: 'FAILED', readError: 'No se pudo leer el sitio' } }).catch(() => undefined);
      })
      .finally(() => this.leyendo.delete(id));
  }

  /** Vuelve a leer uno que no se pudo (sin cupo, lector caído). Un sitio web se puede volver a leer siempre. */
  async retry(agentId: string, id: string) {
    const accountId = await this.cuentaDelAgente(agentId);
    const fila = await this.fila(accountId, agentId, id);
    if (fila.kind === 'WEB') {
      if (this.leyendo.has(id)) throw new BadRequestException('Ya se está leyendo');
      // Se aparta ya: dos clics seguidos no lo leen dos veces.
      this.leyendo.add(id);
      try {
        await this.prisma.aiAgentFile.updateMany({ where: { id, accountId }, data: { status: 'READING', readError: null } });
      } catch (e) {
        this.leyendo.delete(id);
        throw e;
      }
      this.leerEnSegundoPlano(accountId, id, fila.web as unknown as Web);
      return this.prisma.aiAgentFile.findFirst({ where: { id, accountId }, select: VISIBLE });
    }
    const { mimeType, storageRef } = fila;
    if (!mimeType || !storageRef) throw new BadRequestException('Eso no se lee');
    if (fila.status === 'READY') throw new BadRequestException('Ese archivo ya está leído');
    if (this.leyendo.has(id)) throw new BadRequestException('Ya se está leyendo');
    this.leyendo.add(id);
    try {
      const data = await this.storage.read(accountId, storageRef);
      await this.prisma.aiAgentFile.updateMany({ where: { id, accountId }, data: { status: 'READING', readError: null } });
      return await this.leer(accountId, { ...fila, mimeType }, data);
    } finally {
      this.leyendo.delete(id);
    }
  }

  private async leer(accountId: string, fila: { id: string; kind: string; mimeType: string }, data: Uint8Array) {
    const leido =
      fila.kind === 'TEXT'
        ? leerTexto(data)
        : fila.mimeType === WORD || fila.mimeType === EXCEL
          ? leerOffice(fila.mimeType, data)
          : await this.reader.readLoose(accountId, fila.mimeType, data, true).catch((): Lectura => ({ ok: false, reason: 'El lector no está disponible ahora' }));
    await this.prisma.aiAgentFile.updateMany({
      where: { id: fila.id, accountId },
      data: leido.ok ? { status: 'READY', readText: leido.text, readError: null } : { status: 'FAILED', readText: null, readError: leido.reason },
    });
    const actual = await this.prisma.aiAgentFile.findFirst({ where: { id: fila.id, accountId }, select: VISIBLE });
    if (!actual) throw new NotFoundException('Ese archivo ya no está');
    return actual;
  }

  async remove(agentId: string, id: string) {
    const accountId = await this.cuentaDelAgente(agentId);
    const fila = await this.fila(accountId, agentId, id);
    await this.prisma.aiAgentFile.deleteMany({ where: { id, accountId } });
    await this.cleanup(accountId, fila.storageRef ? [fila.storageRef] : []);
    await this.audit.log('ai.agent.file.removed', 'AiAgent', agentId, { fileId: id });
    return { deleted: true };
  }

  /** Las referencias en disco de un agente, para limpiarlas después de borrarlo. */
  async refs(accountId: string, agentId: string) {
    const filas = await this.prisma.aiAgentFile.findMany({ where: { accountId, agentId }, select: { storageRef: true } });
    return filas.flatMap((f) => (f.storageRef ? [f.storageRef] : []));
  }

  /** Borra del disco solo lo que ya no use ningún agente ni ningún mensaje. */
  async cleanup(accountId: string, refs: string[]) {
    for (const storageRef of new Set(refs)) {
      const enUso =
        (await this.prisma.aiAgentFile.count({ where: { accountId, storageRef } })) + (await this.prisma.messageAttachment.count({ where: { accountId, storageRef } }));
      if (!enUso) await this.storage.remove(accountId, storageRef);
    }
  }

  /** El agente duplicado sabe lo mismo: comparte los archivos del disco, sin ocupar espacio nuevo. */
  async copy(accountId: string, from: string, to: string) {
    const filas = await this.prisma.aiAgentFile.findMany({ where: { accountId, agentId: from } });
    if (!filas.length) return;
    await this.prisma.aiAgentFile.createMany({
      data: filas.map(({ id: _id, agentId: _agentId, web, ...f }) => ({
        ...f,
        ...(web ? { web } : {}),
        agentId: to,
        // Uno a medio leer no terminaría nunca en la copia: queda para volver a leerlo.
        ...(f.status === 'READING' ? { status: 'FAILED', readError: 'No se terminó de leer' } : {}),
      })),
    });
  }
}
