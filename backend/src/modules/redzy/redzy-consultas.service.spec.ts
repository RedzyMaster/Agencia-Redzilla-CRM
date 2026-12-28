import { describe, expect, it, vi } from 'vitest';
import { TenantContext } from '../../common/context/tenant-context.js';
import { RedzyConsultasService } from './redzy-consultas.service.js';
import { consultaResueltaSchema, type ConsultaPropuesta, type ConsultaResuelta } from './redzy.schemas.js';

type Rol = 'OWNER' | 'ADMIN' | 'MANAGER' | 'ADVISOR' | 'VIEWER';
const ROLES: Rol[] = ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR', 'VIEWER'];
const SIN_PERMISO = { denied: 'Tu rol no permite ver esto.' };
const MUY_LARGO = { outOfRange: 'Puedo mirar hasta 12 meses. Dime un periodo más corto.' };
const HOY = { kind: 'TODAY' } as const;

const miembro = (userId: string, name: string, isActive = true) => ({ userId, name, role: 'ADVISOR', isActive });
/** `yo` es quien pregunta. */
const EQUIPO = [miembro('yo', 'Laura Gómez'), miembro('u2', 'Camilo Ruiz'), miembro('u3', 'Camilo Díaz'), miembro('u4', 'José  Peña'), miembro('u5', 'Pedro Baja', false)];

const CANALES = [{ id: 'w1', type: 'WHATSAPP', name: 'Ventas' }, { id: 'w2', type: 'WHATSAPP', name: 'Soporte' }, { id: 'i1', type: 'INSTAGRAM', name: 'Marca' }];
const whatsapps = (cuantos: number) => Array.from({ length: cuantos }, (_, i) => ({ id: `w${i}`, type: 'WHATSAPP', name: `Línea ${i}` }));

function setup(o: { role?: Rol; equipo?: ReturnType<typeof miembro>[]; canales?: typeof CANALES } = {}) {
  const users = { listMembers: vi.fn(async () => ({ members: o.equipo ?? EQUIPO, invitations: [] })) };
  const tags = { list: vi.fn(async () => [{ id: 't1', name: 'Interesados' }, { id: 't2', name: 'Pregunta  Precio' }]) };
  const channels = { list: vi.fn(async () => o.canales ?? CANALES) };
  const tenancy = { zonaHorariaActual: vi.fn(async () => 'America/Bogota') };
  const service = new RedzyConsultasService(users as never, tags as never, channels as never, tenancy as never);
  const resolver = (propuesta: ConsultaPropuesta, role: Rol = o.role ?? 'OWNER') =>
    TenantContext.run({ userId: 'yo', accountId: 'acc-1', role, isPlatformAdmin: false }, () => service.resolver(propuesta));
  return { resolver, users, tags, channels, tenancy };
}

/** Comprueba que lo devuelto es una consulta que el navegador puede volver a mandar. */
const valida = (q: unknown) => expect(consultaResueltaSchema.parse(q)).toStrictEqual(q);

describe('resolver', () => {
  describe('tabla de roles', () => {
    //                                                                          OWNER  ADMIN  MANAGER ADVISOR VIEWER
    const tabla: [string, ConsultaPropuesta, boolean, boolean, boolean, boolean, boolean][] = [
      ['conversaciones', { type: 'CONVERSATIONS' }, true, true, true, true, false],
      ['informe', { type: 'REPORT' }, true, true, true, true, false],
      ['contactos', { type: 'CONTACTS' }, true, true, true, true, false],
      ['seguimientos', { type: 'FOLLOWUPS' }, true, true, true, true, false],
      ['resumen del día', { type: 'DAY_SUMMARY' }, true, true, true, true, false],
      ['conversaciones sin asignar', { type: 'CONVERSATIONS', state: 'UNASSIGNED' }, true, true, true, false, false],
      ['equipo', { type: 'TEAM' }, true, true, true, true, false],
      ['conversaciones de otro asesor', { type: 'CONVERSATIONS', advisorName: 'Camilo Ruiz' }, true, true, true, false, false],
      ['equipo, de otro asesor', { type: 'TEAM', advisorName: 'Camilo Ruiz' }, true, true, true, false, false],
      ['actividad de la IA', { type: 'AI_ACTIVITY' }, true, true, true, false, false],
      ['actividad del equipo', { type: 'TEAM_ACTIVITY' }, true, true, false, false, false],
      ['actividad del equipo, de un asesor', { type: 'TEAM_ACTIVITY', advisorName: 'Camilo Ruiz' }, true, true, false, false, false],
    ];
    const celdas = tabla.flatMap(([nombre, propuesta, ...permitidos]) => ROLES.map((role, i) => ({ nombre, role, propuesta, permitido: permitidos[i] })));

    it.each(celdas)('$nombre · $role · permitido: $permitido', async ({ propuesta, role, permitido }) => {
      const { resolver } = setup({ role });
      const r = await resolver(propuesta);
      if (!permitido) return expect(r).toStrictEqual(SIN_PERMISO);
      expect(r).toMatchObject({ type: propuesta.type });
      valida(r);
    });

    it.each(['CONVERSATIONS', 'TEAM'] as const)('el asesor puede pedir %s con su propio nombre', async (type) => {
      const { resolver } = setup({ role: 'ADVISOR' });
      expect(await resolver({ type, advisorName: 'laura' })).toStrictEqual({ type, period: HOY, assigneeId: 'yo' });
    });

    it('al asesor no se le agrega su id si no nombra a nadie: lo limitan los servicios', async () => {
      const { resolver } = setup({ role: 'ADVISOR' });
      expect(await resolver({ type: 'TEAM' })).toStrictEqual({ type: 'TEAM', period: HOY });
    });

    it('lo negado por tipo no consulta nada', async () => {
      const { resolver, users, tags, channels, tenancy } = setup({ role: 'MANAGER' });
      await resolver({ type: 'TEAM_ACTIVITY', advisorName: 'Camilo' });
      for (const fn of [users.listMembers, tags.list, channels.list, tenancy.zonaHorariaActual]) expect(fn).not.toHaveBeenCalled();
    });

    it('a quien no puede, no se le dice si la etiqueta existe', async () => {
      const { resolver } = setup({ role: 'ADVISOR' });
      expect(await resolver({ type: 'CONVERSATIONS', advisorName: 'Camilo Ruiz', tagName: 'fantasma' })).toStrictEqual(SIN_PERMISO);
    });
  });

  describe('asesor', () => {
    it('«dos Camilos» pregunta cuál, con una opción por persona y su consulta lista', async () => {
      const { resolver } = setup();
      const r = await resolver({ type: 'CONVERSATIONS', period: { kind: 'THIS_WEEK' }, state: 'UNANSWERED', advisorName: 'camilo', tagName: 'interesados', channel: 'INSTAGRAM' });
      const base = { type: 'CONVERSATIONS', period: { kind: 'THIS_WEEK' }, state: 'UNANSWERED', tagId: 't1', channelIds: ['i1'] };
      expect(r).toStrictEqual({
        clarify: '¿A cuál «camilo» te refieres?',
        options: [
          { label: 'Camilo Ruiz', query: { ...base, assigneeId: 'u2' } },
          { label: 'Camilo Díaz', query: { ...base, assigneeId: 'u3' } },
        ],
      });
      for (const o of (r as { options: { query: ConsultaResuelta }[] }).options) valida(o.query);
    });

    it.each(['CAMILO DIAZ', '  camilo   díaz ', 'Camilo Díaz'])('el nombre completo «%s» encuentra a una sola persona', async (advisorName) => {
      const { resolver } = setup();
      expect(await resolver({ type: 'TEAM', advisorName })).toStrictEqual({ type: 'TEAM', period: HOY, assigneeId: 'u3' });
    });

    it('las tildes y los espacios de más guardados tampoco importan', async () => {
      const { resolver } = setup();
      expect(await resolver({ type: 'TEAM', advisorName: 'jose pena' })).toMatchObject({ assigneeId: 'u4' });
    });

    it.each(['Marta', 'Cami', 'Ruiz'])('«%s» no es nadie: lo dice, sin opciones', async (advisorName) => {
      const { resolver } = setup();
      expect(await resolver({ type: 'CONVERSATIONS', advisorName })).toStrictEqual({ clarify: `No encontré a «${advisorName}» en tu equipo.`, options: [] });
    });

    it.each(['Pedro Baja', 'Pedro'])('un miembro inactivo no cuenta: «%s» no se encuentra', async (advisorName) => {
      const { resolver } = setup();
      expect(await resolver({ type: 'TEAM', advisorName })).toStrictEqual({ clarify: `No encontré a «${advisorName}» en tu equipo.`, options: [] });
    });

    it('un inactivo con el mismo nombre no abre una pregunta: queda el activo', async () => {
      const { resolver } = setup({ equipo: [miembro('u2', 'Camilo Ruiz'), miembro('u3', 'Camilo Díaz', false)] });
      expect(await resolver({ type: 'TEAM', advisorName: 'Camilo' })).toStrictEqual({ type: 'TEAM', period: HOY, assigneeId: 'u2' });
    });
  });

  describe('lo que un asesor pide con un nombre', () => {
    const DOS_CAMILOS = [miembro('u2', 'Camilo Ruiz'), miembro('yo', 'Camilo Díaz')];

    it('si la única coincidencia es él, se resuelve a sí mismo', async () => {
      const { resolver } = setup({ role: 'ADVISOR' });
      expect(await resolver({ type: 'CONVERSATIONS', advisorName: 'Laura Gómez' })).toStrictEqual({ type: 'CONVERSATIONS', period: HOY, assigneeId: 'yo' });
    });

    it('siendo Camilo y habiendo otro Camilo, se resuelve a sí mismo sin preguntar', async () => {
      const { resolver } = setup({ role: 'ADVISOR', equipo: DOS_CAMILOS });
      const r = await resolver({ type: 'CONVERSATIONS', advisorName: 'Camilo', tagName: 'interesados' });
      expect(r).toStrictEqual({ type: 'CONVERSATIONS', period: HOY, assigneeId: 'yo', tagId: 't1' });
      valida(r);
    });

    it('si hay coincidencias y ninguna es él, se le niega', async () => {
      const { resolver } = setup({ role: 'ADVISOR' });
      expect(await resolver({ type: 'CONVERSATIONS', advisorName: 'Camilo' })).toStrictEqual(SIN_PERMISO);
    });

    it('si no hay coincidencias, lee que no lo encontró', async () => {
      const { resolver } = setup({ role: 'ADVISOR', equipo: DOS_CAMILOS });
      expect(await resolver({ type: 'CONVERSATIONS', advisorName: 'Marta' })).toStrictEqual({ clarify: 'No encontré a «Marta» en tu equipo.', options: [] });
    });
  });

  describe('etiqueta y canal', () => {
    it.each(['INTERESADOS', ' Interesádos '])('la etiqueta «%s» se convierte en su id', async (tagName) => {
      const { resolver } = setup();
      expect(await resolver({ type: 'CONTACTS', tagName })).toStrictEqual({ type: 'CONTACTS', tagId: 't1' });
    });

    it('los espacios de más dentro del nombre de la etiqueta no importan', async () => {
      const { resolver } = setup();
      expect(await resolver({ type: 'CONTACTS', tagName: 'pregunta precio' })).toMatchObject({ tagId: 't2' });
    });

    it.each(['CONTACTS', 'CONVERSATIONS'] as const)('una etiqueta que no existe lo dice (%s)', async (type) => {
      const { resolver } = setup();
      expect(await resolver({ type, tagName: 'VIP' })).toStrictEqual({ clarify: 'No existe la etiqueta «VIP».', options: [] });
    });

    it('con dos Camilos y una etiqueta que no existe, no ofrece opciones que no filtran por ella', async () => {
      const { resolver } = setup();
      expect(await resolver({ type: 'CONVERSATIONS', advisorName: 'Camilo', tagName: 'VIP' })).toStrictEqual({ clarify: 'No existe la etiqueta «VIP».', options: [] });
    });

    it('el tipo de canal se convierte en los ids de todos los canales de ese tipo', async () => {
      const { resolver } = setup();
      const r = await resolver({ type: 'CONVERSATIONS', channel: 'WHATSAPP' });
      expect(r).toStrictEqual({ type: 'CONVERSATIONS', period: HOY, channelIds: ['w1', 'w2'] });
      valida(r);
    });

    it.each([
      ['TELEGRAM', 'Telegram'],
      ['WEBCHAT', 'chat web'],
    ] as const)('sin canales de %s lo dice', async (channel, nombre) => {
      const { resolver } = setup();
      expect(await resolver({ type: 'CONVERSATIONS', channel })).toStrictEqual({ clarify: `No tienes canales de ${nombre}.`, options: [] });
    });
  });

  describe('muchos canales del mismo tipo', () => {
    it('con 20 la consulta los lleva todos', async () => {
      const { resolver } = setup({ canales: whatsapps(20) });
      const r = await resolver({ type: 'CONVERSATIONS', channel: 'WHATSAPP' });
      expect((r as ConsultaResuelta).channelIds).toHaveLength(20);
      valida(r);
    });

    it('con 21 pide cuál, sin recortar', async () => {
      const { resolver } = setup({ canales: whatsapps(21) });
      expect(await resolver({ type: 'CONVERSATIONS', channel: 'WHATSAPP' })).toStrictEqual({ clarify: 'Tienes más de 20 canales de WhatsApp. Todavía no puedo filtrar por ese tipo de canal.', options: [] });
    });
  });

  describe('periodo', () => {
    it.each(['REPORT', 'TEAM', 'AI_ACTIVITY', 'TEAM_ACTIVITY', 'CONVERSATIONS'] as const)('%s sin periodo es hoy', async (type) => {
      const { resolver } = setup();
      expect(await resolver({ type })).toStrictEqual({ type, period: HOY });
    });

    it.each([
      [{ type: 'CONVERSATIONS', state: 'UNANSWERED' }],
      [{ type: 'CONTACTS', status: 'NEW', search: 'ana' }],
      [{ type: 'FOLLOWUPS', bucket: 'OVERDUE' }],
      [{ type: 'DAY_SUMMARY' }],
    ] as const)('%o pasa igual, sin periodo', async (propuesta) => {
      const { resolver } = setup();
      const r = await resolver(propuesta);
      expect(r).toStrictEqual(propuesta);
      valida(r);
    });

    it.each([
      { kind: 'LAST_N_DAYS', days: 367 },
      { kind: 'RANGE', from: '2025-01-01', to: '2026-01-02' },
    ] as const)('367 días ($kind) está fuera de rango', async (period) => {
      const { resolver, tenancy } = setup();
      expect(await resolver({ type: 'REPORT', period })).toStrictEqual(MUY_LARGO);
      expect(tenancy.zonaHorariaActual).toHaveBeenCalled();
    });

    it.each([
      { kind: 'LAST_N_DAYS', days: 366 },
      { kind: 'RANGE', from: '2025-01-01', to: '2026-01-01' },
    ] as const)('366 días ($kind) vale y el periodo sigue dicho con palabras', async (period) => {
      const { resolver } = setup();
      const r = await resolver({ type: 'REPORT', period });
      expect(r).toStrictEqual({ type: 'REPORT', period });
      valida(r);
    });

    it('el rol va antes que el periodo: a quien no puede no se le habla del máximo', async () => {
      const { resolver } = setup({ role: 'ADVISOR' });
      expect(await resolver({ type: 'AI_ACTIVITY', period: { kind: 'LAST_N_DAYS', days: 400 } })).toStrictEqual(SIN_PERMISO);
    });
  });
});
