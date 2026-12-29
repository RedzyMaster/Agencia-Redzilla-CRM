import { createHash } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { TenantContext } from '../../common/context/tenant-context.js';
import type { ChannelType } from '../../generated/prisma/client.js';
import { rangoFlexible, type Periodo } from '../analytics/period.js';
import { AnalyticsService } from '../analytics/analytics.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ChannelsService } from '../channels/channels.service.js';
import { IdentityService } from '../identity/identity.service.js';
import { InboxService } from '../inbox/inbox.service.js';
import type { InboxView } from '../inbox/inbox.types.js';
import { TagsService } from '../tags/tags.service.js';
import { TasksService } from '../tasks/tasks.service.js';
import { TenancyService } from '../tenancy/tenancy.service.js';
import { UsersService } from '../users/users.service.js';
import {
  respuestaDeActividadDeIA,
  respuestaDeActividadDelEquipo,
  respuestaDeContactos,
  respuestaDeConversaciones,
  respuestaDeEquipo,
  respuestaDeInforme,
  respuestaDelDia,
  respuestaDeSeguimientos,
  type Contexto,
} from './redzy-respuestas.js';
import { consultaFueraDelPlan, rolPermiteConsulta, type ConsultaPropuesta, type ConsultaResuelta, type RespuestaRedzy, type TipoConsulta } from './redzy.schemas.js';

export type ResultadoDeResolver = ConsultaResuelta | { clarify: string; options: { label: string; query: ConsultaResuelta }[] } | { denied: string } | { outOfRange: string };

const SIN_PERMISO = 'Tu rol no permite ver esto.';
const PERIODO_MUY_LARGO = 'Puedo mirar hasta 12 meses. Dime un periodo más corto.';
/** Los canales que caben en una consulta resuelta (`consultaResueltaSchema`). */
const MAX_CANALES = 20;
/** Las consultas de algo que pasó en un tiempo: sin periodo, es hoy. */
const CON_PERIODO: readonly TipoConsulta[] = ['REPORT', 'TEAM', 'AI_ACTIVITY', 'TEAM_ACTIVITY'];
const CANAL: Record<ChannelType, string> = { WHATSAPP: 'WhatsApp', WEBCHAT: 'chat web', INSTAGRAM: 'Instagram', MESSENGER: 'Messenger', TELEGRAM: 'Telegram', TIKTOK: 'TikTok' };

/** El error de una consulta que no se puede atender tal como llegó. */
const NO_SE_PUDO = 'No pude consultarlo. Intenta de nuevo.';
const POR_PAGINA = 10;
/** Los filtros que admite cada tema: uno de más no se ignora, porque la respuesta saldría sin filtrar. */
const CAMPOS: Record<TipoConsulta, readonly string[]> = {
  CONVERSATIONS: ['period', 'state', 'assigneeId', 'tagId', 'channelIds'],
  REPORT: ['period'],
  TEAM: ['period', 'assigneeId'],
  CONTACTS: ['tagId', 'status', 'search'],
  FOLLOWUPS: ['bucket'],
  AI_ACTIVITY: ['period'],
  TEAM_ACTIVITY: ['period', 'assigneeId'],
  DAY_SUMMARY: [],
};
const VISTAS: Record<NonNullable<ConsultaResuelta['state']>, InboxView> = { UNANSWERED: 'unanswered', UNREAD: 'unread', OVERDUE: 'overdue', UNASSIGNED: 'unassigned', HANDOFF: 'handoff' };
const TRAMOS = { OVERDUE: 'overdue', TODAY: 'today', UPCOMING: 'upcoming' } as const;

/** La misma consulta da la misma huella aunque sus llaves lleguen en otro orden. No deja leer lo buscado. */
function huellaDe(accountId: string, q: ConsultaResuelta): string {
  const enOrden = (_: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);
  return createHash('sha256').update(JSON.stringify([accountId, q], enOrden)).digest('base64url').slice(0, 16);
}

/*
 * El cursor de «Ver más»: la huella de la consulta, por dónde sigue y, en Contactos, el total de la primera página. Para
 * quien llama es opaco; no lleva nombres ni lo buscado.
 */
const codificarCursor = (datos: unknown[]) => Buffer.from(JSON.stringify(datos)).toString('base64url');

/** Lo que se le acepta a un cursor de esta consulta; `null` si su respuesta nunca ofrece «Ver más». */
function formaDelCursor(q: ConsultaResuelta, huella: string) {
  const salto = z.string().regex(/^[1-9]\d{0,6}$/);
  const id = z.string().min(1);
  const marca = z.literal(huella);
  if (q.type === 'CONTACTS') return z.tuple([marca, id, z.number().int().min(0)]);
  if (q.type === 'TEAM_ACTIVITY') return z.tuple([marca, id]);
  // Los pendientes sin periodo enlazan a la Bandeja: no paginan aquí.
  if (q.type === 'TEAM' || q.type === 'FOLLOWUPS' || (q.type === 'CONVERSATIONS' && !(q.state && !q.period))) return z.tuple([marca, salto]);
  return null;
}

function leerCursor(cursor: string, q: ConsultaResuelta, huella: string): { posicion: string; total?: number } {
  let datos: unknown;
  try {
    datos = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw new BadRequestException(NO_SE_PUDO);
  }
  const leido = formaDelCursor(q, huella)?.safeParse(datos);
  if (!leido?.success) throw new BadRequestException(NO_SE_PUDO);
  const [, posicion, total] = leido.data as [string, string, number?];
  return { posicion, total };
}

/** Para comparar nombres: sin tildes, mayúsculas ni espacios de más. */
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** La escrita igual; si no hay, las que coinciden sin contar mayúsculas, tildes ni espacios. */
function etiquetasLlamadas<T extends { name: string }>(todas: T[], dicho: string): T[] {
  const exactas = todas.filter((t) => t.name.trim() === dicho.trim());
  return exactas.length ? exactas : todas.filter((t) => norm(t.name) === norm(dicho));
}

/** El nombre completo, o su comienzo en palabras enteras («maría fernanda»). */
function miembrosLlamados<T extends { name: string }>(todos: T[], dicho: string): T[] {
  const buscado = norm(dicho);
  // Con nombre y apellido, quien se llama exactamente así gana a quien solo empieza igual.
  const exactos = buscado.includes(' ') ? todos.filter((m) => norm(m.name) === buscado) : [];
  return exactos.length ? exactos : todos.filter((m) => `${norm(m.name)} `.startsWith(`${buscado} `));
}

/** Una opción por persona. Si dos se llaman igual, su rótulo lleva el correo. */
function opcionesDeAsesor(asesores: { userId: string; name: string; email: string }[], query: ConsultaResuelta) {
  return asesores.map((m) => {
    const repetido = asesores.filter((otro) => norm(otro.name) === norm(m.name)).length > 1;
    return { label: repetido ? `${m.name} · ${m.email}` : m.name, query: { ...query, assigneeId: m.userId } };
  });
}

/** `CONVERSATIONS` con estado y sin periodo son los pendientes de ahora. */
function periodoDe(propuesta: ConsultaPropuesta): Periodo | undefined {
  const dicho = 'period' in propuesta ? propuesta.period : undefined;
  if (dicho) return dicho;
  const esDeHoy = CON_PERIODO.includes(propuesta.type) || (propuesta.type === 'CONVERSATIONS' && !propuesta.state);
  return esDeHoy ? { kind: 'TODAY' } : undefined;
}

/** Las consultas de Redzy sobre la cuenta. No llama a la IA y solo lee por los servicios dueños, que filtran por cuenta. */
@Injectable()
export class RedzyConsultasService {
  constructor(
    private readonly users: UsersService,
    private readonly tags: TagsService,
    private readonly channels: ChannelsService,
    private readonly tenancy: TenancyService,
    private readonly inbox: InboxService,
    private readonly analytics: AnalyticsService,
    private readonly identity: IdentityService,
    private readonly tasks: TasksService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Responde una consulta ya resuelta. Llega del navegador: antes de pedir datos se vuelven a comprobar el rol, los
   * filtros y que cada id sea de la cuenta. No llama a la IA.
   */
  async ejecutar(q: ConsultaResuelta, cursor?: string): Promise<RespuestaRedzy> {
    const { role, userId, accountId, basico } = TenantContext.current();
    const filtraPorOtroAsesor = !!q.assigneeId && q.assigneeId !== userId;
    if (!rolPermiteConsulta(role, q, { filtraPorOtroAsesor })) throw new ForbiddenException(SIN_PERMISO);
    const fueraDelPlan = basico ? consultaFueraDelPlan(q) : null;
    if (fueraDelPlan) throw new ForbiddenException(fueraDelPlan);
    if (Object.entries(q).some(([campo, valor]) => campo !== 'type' && valor !== undefined && !CAMPOS[q.type].includes(campo))) throw new BadRequestException(NO_SE_PUDO);

    const timezone = await this.tenancy.zonaHorariaActual();
    const ahora = new Date();
    const rango = rangoFlexible(q.period ?? { kind: 'TODAY' }, timezone, ahora);
    if ('outOfRange' in rango) throw new BadRequestException(PERIODO_MUY_LARGO);
    const huella = huellaDe(accountId, q);
    const desde = cursor === undefined ? undefined : leerCursor(cursor, q, huella);

    const contexto: Contexto = { query: q, timezone, ahora, nombres: await this.nombresDe(q), esAsesor: role === 'ADVISOR', basico };
    const respuesta = await this.responder(contexto, rango, desde);
    // El total de Contactos solo llega en la primera página: desde ahí viaja en el cursor.
    const more = respuesta.list?.more;
    if (more?.kind === 'page') more.cursor = codificarCursor([huella, more.cursor, ...(q.type === 'CONTACTS' ? [respuesta.list!.total] : [])]);
    return respuesta;
  }

  /** Los nombres de los filtros, sacados de la cuenta. Un id que no es de ella (o de un miembro inactivo) se rechaza. */
  private async nombresDe({ assigneeId, tagId, channelIds }: ConsultaResuelta): Promise<NonNullable<Contexto['nombres']>> {
    const nombres: NonNullable<Contexto['nombres']> = {};
    if (assigneeId) {
      const miembro = (await this.users.listMembers()).members.find((m) => m.userId === assigneeId && m.isActive);
      if (!miembro) throw new NotFoundException(NO_SE_PUDO);
      nombres.asesor = miembro.name;
    }
    if (tagId) {
      const etiqueta = (await this.tags.list()).find((t) => t.id === tagId);
      if (!etiqueta) throw new NotFoundException(NO_SE_PUDO);
      nombres.etiqueta = etiqueta.name;
    }
    if (channelIds?.length) {
      const canales = await this.channels.list();
      const tipos = channelIds.map((id) => canales.find((c) => c.id === id)?.type);
      if (tipos.includes(undefined)) throw new NotFoundException(NO_SE_PUDO);
      // La frase nombra un solo tipo de canal, que es como los arma `resolver`.
      if (new Set(tipos).size > 1) throw new BadRequestException(NO_SE_PUDO);
      nombres.canal = tipos[0];
    }
    return nombres;
  }

  /** Pide cada dato a su servicio dueño (ellos limitan al asesor a lo suyo) y arma la respuesta. */
  private async responder(c: Contexto, rango: { from: Date; to: Date }, desde?: { posicion: string; total?: number }): Promise<RespuestaRedzy> {
    const q = c.query;
    switch (q.type) {
      case 'CONVERSATIONS': {
        const filtros = { channelId: q.channelIds?.join(',') || undefined, assigneeId: q.assigneeId, tagId: q.tagId };
        const skip = Number(desde?.posicion ?? 0);
        const [actividad, { total, items }] = await Promise.all([
          q.state ? undefined : this.inbox.activityInWindow({ ...rango, ...filtros }),
          this.inbox.listFiltered({ view: q.state && VISTAS[q.state], inbound: q.state && !q.period ? undefined : rango, ...filtros, order: 'waiting', take: POR_PAGINA, skip }),
        ]);
        const siguiente = skip + POR_PAGINA;
        return respuestaDeConversaciones(c, { actividad, total, chats: items, ...(total > siguiente && { cursor: String(siguiente) }) });
      }
      case 'REPORT':
        return respuestaDeInforme(c, await this.analytics.overview(rango));
      case 'AI_ACTIVITY':
        return respuestaDeActividadDeIA(c, await this.analytics.overview(rango));
      case 'TEAM': {
        const miembros = (await this.analytics.team(rango))
          .filter((m) => !q.assigneeId || m.userId === q.assigneeId)
          // Con desempate: cada página se corta por posición y los empatados no pueden cambiar de sitio.
          .sort((a, b) => (c.basico ? b.conversations - a.conversations : b.wonValue - a.wonValue) || a.name.localeCompare(b.name, 'es') || a.userId.localeCompare(b.userId));
        return respuestaDeEquipo(c, { miembros, desde: Number(desde?.posicion ?? 0) });
      }
      case 'CONTACTS': {
        const { items, nextCursor, total } = await this.identity.list({ tagIds: q.tagId ? [q.tagId] : undefined, statuses: q.status && [q.status], search: q.search, take: POR_PAGINA, cursor: desde?.posicion });
        return respuestaDeContactos(c, { total: desde?.total ?? (total as number), contactos: items, ...(nextCursor && { cursor: nextCursor }) });
      }
      case 'FOLLOWUPS': {
        const conteos = await this.tasks.counts();
        const inicio = Number(desde?.posicion ?? 0);
        // Los grupos van uno tras otro (vencidos, hoy, próximos): con sus cifras se sabe de cuál sale cada renglón.
        let salto = inicio;
        let faltan = POR_PAGINA;
        const paginas: ReturnType<TasksService['list']>[] = [];
        for (const bucket of q.bucket ? [TRAMOS[q.bucket]] : Object.values(TRAMOS)) {
          const take = Math.min(Math.max(conteos[bucket] - salto, 0), faltan);
          if (take) paginas.push(this.tasks.list({ bucket, skip: salto, take }));
          salto = Math.max(salto - conteos[bucket], 0);
          faltan -= take;
        }
        return respuestaDeSeguimientos(c, { conteos, tareas: (await Promise.all(paginas)).flat(), desde: inicio });
      }
      case 'TEAM_ACTIVITY': {
        const { accountId } = TenantContext.current();
        // Lo mismo que la pantalla de auditoría, sea cual sea el origen. La ventana es `[from, to)` y la auditoría incluye su `to`.
        const filtro = { actorId: q.assigneeId, from: rango.from, to: new Date(rango.to.getTime() - 1) };
        const [total, { items, nextCursor }] = await Promise.all([
          this.audit.countForAccount(accountId, filtro),
          this.audit.listForAccount(accountId, { ...filtro, cursor: desde?.posicion, take: POR_PAGINA }),
        ]);
        return respuestaDeActividadDelEquipo(c, { total, items, ...(nextCursor && { cursor: nextCursor }) });
      }
      case 'DAY_SUMMARY': {
        const [actividad, seguimientos, { kpis, currency, ai }] = await Promise.all([this.inbox.activityInWindow(rango), this.tasks.counts(), this.analytics.overview(rango)]);
        return respuestaDelDia(c, { actividad, seguimientos, kpis, currency, ai });
      }
    }
  }

  /** Convierte lo que la IA propuso en nombres en una consulta con ids de la cuenta, o dice por qué no. */
  async resolver(propuesta: ConsultaPropuesta): Promise<ResultadoDeResolver> {
    const { role, userId, basico } = TenantContext.current();
    const permitida = (filtraPorOtroAsesor: boolean) => rolPermiteConsulta(role, propuesta, { filtraPorOtroAsesor });
    if (!permitida(false)) return { denied: SIN_PERMISO };
    const fueraDelPlan = basico ? consultaFueraDelPlan(propuesta) : null;
    if (fueraDelPlan) return { denied: fueraDelPlan };

    const { advisorName, tagName, channel, ...resto } = { advisorName: undefined, tagName: undefined, channel: undefined, ...propuesta };
    // Lo primero es el asesor: a quien no puede mirar a otro no se le dice nada más.
    let asesores: { userId: string; name: string; email: string }[] = [];
    let assigneeId: string | undefined;
    if (advisorName) {
      const { members } = await this.users.listMembers();
      const coinciden = miembrosLlamados(members.filter((m) => m.isActive), advisorName);
      if (!coinciden.length) return { clarify: `No encontré a «${advisorName}» en tu equipo.`, options: [] };
      asesores = coinciden.filter((m) => permitida(m.userId !== userId));
      if (!asesores.length) return { denied: SIN_PERMISO };
      // Al asesor solo le queda él mismo: nunca se le pregunta cuál. A los demás, con dos del mismo nombre, sí.
      if (role === 'ADVISOR' || coinciden.length === 1) assigneeId = asesores[0].userId;
    }

    const period = periodoDe(propuesta);
    if (period && 'outOfRange' in rangoFlexible(period, await this.tenancy.zonaHorariaActual())) return { outOfRange: PERIODO_MUY_LARGO };

    const query: ConsultaResuelta = { ...resto, ...(period && { period }), ...(assigneeId && { assigneeId }) };

    let etiquetas: { id: string; name: string }[] = [];
    if (tagName) {
      etiquetas = etiquetasLlamadas(await this.tags.list(), tagName);
      if (!etiquetas.length) return { clarify: `No existe la etiqueta «${tagName}».`, options: [] };
      if (etiquetas.length === 1) query.tagId = etiquetas[0].id;
    }

    if (channel) {
      const ids = (await this.channels.list()).filter((c) => c.type === channel).map((c) => c.id);
      if (!ids.length) return { clarify: `No tienes canales de ${CANAL[channel]}.`, options: [] };
      // No se recorta: las cifras saldrían incompletas sin avisar.
      if (ids.length > MAX_CANALES) return { clarify: `Tienes más de ${MAX_CANALES} canales de ${CANAL[channel]}. Todavía no puedo filtrar por ese tipo de canal.`, options: [] };
      query.channelIds = ids;
    }

    // Lo que falte por elegir sale en las opciones, sin perder ningún otro filtro.
    const porAsesor = advisorName && !assigneeId ? opcionesDeAsesor(asesores, query) : [];
    if (etiquetas.length > 1) {
      const bases = porAsesor.length ? porAsesor : [{ label: '', query }];
      const options = bases.flatMap((b) => etiquetas.map((t) => ({ label: [b.label, t.name].filter(Boolean).join(' · '), query: { ...b.query, tagId: t.id } })));
      // Si las opciones cambian de asesor y de etiqueta, la pregunta no nombra solo una de las dos.
      return { clarify: porAsesor.length ? '¿A cuál te refieres?' : `¿Cuál etiqueta «${tagName}»?`, options };
    }
    if (porAsesor.length) return { clarify: `¿A cuál «${advisorName}» te refieres?`, options: porAsesor };
    return query;
  }
}
