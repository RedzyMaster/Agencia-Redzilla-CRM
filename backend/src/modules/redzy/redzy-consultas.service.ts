import { Injectable } from '@nestjs/common';
import { TenantContext } from '../../common/context/tenant-context.js';
import type { ChannelType } from '../../generated/prisma/client.js';
import { rangoFlexible, type Periodo } from '../analytics/period.js';
import { ChannelsService } from '../channels/channels.service.js';
import { TagsService } from '../tags/tags.service.js';
import { TenancyService } from '../tenancy/tenancy.service.js';
import { UsersService } from '../users/users.service.js';
import { rolPermiteConsulta, type ConsultaPropuesta, type ConsultaResuelta, type TipoConsulta } from './redzy.schemas.js';

export type ResultadoDeResolver = ConsultaResuelta | { clarify: string; options: { label: string; query: ConsultaResuelta }[] } | { denied: string } | { outOfRange: string };

const SIN_PERMISO = 'Tu rol no permite ver esto.';
const PERIODO_MUY_LARGO = 'Puedo mirar hasta 12 meses. Dime un periodo más corto.';
/** Los canales que caben en una consulta resuelta (`consultaResueltaSchema`). */
const MAX_CANALES = 20;
/** Las consultas de algo que pasó en un tiempo: sin periodo, es hoy. */
const CON_PERIODO: readonly TipoConsulta[] = ['REPORT', 'TEAM', 'AI_ACTIVITY', 'TEAM_ACTIVITY'];
const CANAL: Record<ChannelType, string> = { WHATSAPP: 'WhatsApp', WEBCHAT: 'chat web', INSTAGRAM: 'Instagram', MESSENGER: 'Messenger', TELEGRAM: 'Telegram', TIKTOK: 'TikTok' };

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
  ) {}

  /** Convierte lo que la IA propuso en nombres en una consulta con ids de la cuenta, o dice por qué no. */
  async resolver(propuesta: ConsultaPropuesta): Promise<ResultadoDeResolver> {
    const { role, userId } = TenantContext.current();
    const permitida = (filtraPorOtroAsesor: boolean) => rolPermiteConsulta(role, propuesta, { filtraPorOtroAsesor });
    if (!permitida(false)) return { denied: SIN_PERMISO };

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
