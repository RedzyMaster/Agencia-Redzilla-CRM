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

    const period = periodoDe(propuesta);
    if (period && 'outOfRange' in rangoFlexible(period, await this.tenancy.zonaHorariaActual())) return { outOfRange: PERIODO_MUY_LARGO };

    const { advisorName, tagName, channel, ...resto } = { advisorName: undefined, tagName: undefined, channel: undefined, ...propuesta };
    const query: ConsultaResuelta = { ...resto, ...(period && { period }) };

    // Lo primero es el asesor: a quien no puede mirar a otro no se le dice nada más.
    let asesores: { userId: string; name: string }[] = [];
    if (advisorName) {
      const buscado = norm(advisorName);
      const { members } = await this.users.listMembers();
      const coinciden = members.filter((m) => m.isActive && [norm(m.name), norm(m.name).split(' ')[0]].includes(buscado));
      if (!coinciden.length) return { clarify: `No encontré a «${advisorName}» en tu equipo.`, options: [] };
      asesores = coinciden.filter((m) => permitida(m.userId !== userId));
      if (!asesores.length) return { denied: SIN_PERMISO };
      // Al asesor solo le queda él mismo: nunca se le pregunta cuál. A los demás, con dos del mismo nombre, sí.
      if (role === 'ADVISOR' || coinciden.length === 1) query.assigneeId = asesores[0].userId;
    }

    if (tagName) {
      const etiqueta = (await this.tags.list()).find((t) => norm(t.name) === norm(tagName));
      if (!etiqueta) return { clarify: `No existe la etiqueta «${tagName}».`, options: [] };
      query.tagId = etiqueta.id;
    }

    if (channel) {
      const ids = (await this.channels.list()).filter((c) => c.type === channel).map((c) => c.id);
      if (!ids.length) return { clarify: `No tienes canales de ${CANAL[channel]}.`, options: [] };
      // No se recorta: las cifras saldrían incompletas sin avisar.
      if (ids.length > MAX_CANALES) return { clarify: `Tienes más de ${MAX_CANALES} canales de ${CANAL[channel]}. Todavía no puedo filtrar por ese tipo de canal.`, options: [] };
      query.channelIds = ids;
    }

    if (advisorName && !query.assigneeId) {
      return { clarify: `¿A cuál «${advisorName}» te refieres?`, options: asesores.map((m) => ({ label: m.name, query: { ...query, assigneeId: m.userId } })) };
    }
    return query;
  }
}
