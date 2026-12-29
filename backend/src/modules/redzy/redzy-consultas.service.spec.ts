import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantContext } from '../../common/context/tenant-context.js';
import { TasksService } from '../tasks/tasks.service.js';
import { RedzyConsultasService } from './redzy-consultas.service.js';
import { consultaResueltaSchema, consultarSchema, type ConsultaPropuesta, type ConsultaResuelta, type RespuestaRedzy } from './redzy.schemas.js';

type Rol = 'OWNER' | 'ADMIN' | 'MANAGER' | 'ADVISOR' | 'VIEWER';
const ROLES: Rol[] = ['OWNER', 'ADMIN', 'MANAGER', 'ADVISOR', 'VIEWER'];
const SIN_PERMISO = { denied: 'Tu rol no permite ver esto.' };
const MUY_LARGO = { outOfRange: 'Puedo mirar hasta 12 meses. Dime un periodo más corto.' };
const HOY = { kind: 'TODAY' } as const;

const miembro = (userId: string, name: string, isActive = true) => ({ userId, name, email: `${userId}@redzy.test`, role: 'ADVISOR', isActive });
/** `yo` es quien pregunta. */
const EQUIPO = [miembro('yo', 'Laura Gómez'), miembro('u2', 'Camilo Ruiz'), miembro('u3', 'Camilo Díaz'), miembro('u4', 'José  Peña'), miembro('u5', 'Pedro Baja', false)];

const CANALES = [{ id: 'w1', type: 'WHATSAPP', name: 'Ventas' }, { id: 'w2', type: 'WHATSAPP', name: 'Soporte' }, { id: 'i1', type: 'INSTAGRAM', name: 'Marca' }];
const whatsapps = (cuantos: number) => Array.from({ length: cuantos }, (_, i) => ({ id: `w${i}`, type: 'WHATSAPP', name: `Línea ${i}` }));

function setup(o: { role?: Rol; equipo?: ReturnType<typeof miembro>[]; canales?: typeof CANALES; etiquetas?: { id: string; name: string }[] } = {}) {
  const users = { listMembers: vi.fn(async () => ({ members: o.equipo ?? EQUIPO, invitations: [] })) };
  const tags = { list: vi.fn(async () => o.etiquetas ?? [{ id: 't1', name: 'Interesados' }, { id: 't2', name: 'Pregunta  Precio' }]) };
  const channels = { list: vi.fn(async () => o.canales ?? CANALES) };
  const tenancy = { zonaHorariaActual: vi.fn(async () => 'America/Bogota') };
  const service = new RedzyConsultasService(users as never, tags as never, channels as never, tenancy as never, {} as never, {} as never, {} as never, {} as never, {} as never);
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

  describe('nombres compuestos', () => {
    const MARIAS = [miembro('u6', 'María Fernanda Ríos'), miembro('u7', 'María José Lara')];

    it.each(['María Fernanda', 'maria fernanda rios', ' MARÍA   FERNANDA '])('«%s» encuentra a María Fernanda Ríos', async (advisorName) => {
      const { resolver } = setup({ equipo: MARIAS });
      expect(await resolver({ type: 'TEAM', advisorName })).toStrictEqual({ type: 'TEAM', period: HOY, assigneeId: 'u6' });
    });

    it('«maría» sigue encontrando a las dos', async () => {
      const { resolver } = setup({ equipo: MARIAS });
      const r = await resolver({ type: 'TEAM', advisorName: 'maría' });
      expect((r as { options: { label: string }[] }).options.map((x) => x.label)).toStrictEqual(['María Fernanda Ríos', 'María José Lara']);
    });

    it.each(['mar', 'maría f', 'fernanda ríos'])('«%s» no es el comienzo en palabras enteras', async (advisorName) => {
      const { resolver } = setup({ equipo: MARIAS });
      expect(await resolver({ type: 'TEAM', advisorName })).toStrictEqual({ clarify: `No encontré a «${advisorName}» en tu equipo.`, options: [] });
    });
  });

  describe('el nombre completo exacto gana a quien solo empieza igual', () => {
    const PARECIDOS = [miembro('u2', 'Camilo Ruiz'), miembro('yo', 'Camilo Ruiz Pérez')];

    it('el asesor que nombra así a otro lee que su rol no lo permite', async () => {
      const { resolver } = setup({ role: 'ADVISOR', equipo: PARECIDOS });
      expect(await resolver({ type: 'TEAM', advisorName: 'Camilo Ruiz' })).toStrictEqual(SIN_PERMISO);
    });

    it('a los demás roles se les resuelve directo', async () => {
      const { resolver } = setup({ equipo: PARECIDOS });
      expect(await resolver({ type: 'TEAM', advisorName: 'camilo ruiz' })).toStrictEqual({ type: 'TEAM', period: HOY, assigneeId: 'u2' });
    });

    it('con una sola palabra no hay preferencia: pregunta por los dos', async () => {
      const { resolver } = setup({ equipo: [miembro('u2', 'Camilo'), miembro('u3', 'Camilo Ruiz')] });
      const r = await resolver({ type: 'TEAM', advisorName: 'Camilo' });
      expect((r as { options: { label: string }[] }).options.map((x) => x.label)).toStrictEqual(['Camilo', 'Camilo Ruiz']);
    });
  });

  describe('dos miembros con el mismo nombre completo', () => {
    it.each([
      ['escrito igual', 'Camilo Ruiz'],
      ['que solo difiere en tildes y mayúsculas', 'camilo ruíz'],
    ])('nombrados completos, con el otro %s, se pregunta con el correo', async (_caso, otro) => {
      const { resolver } = setup({ equipo: [miembro('u2', 'Camilo Ruiz'), miembro('u8', otro), miembro('u9', 'Camilo Ruiz Pérez')] });
      expect(await resolver({ type: 'TEAM', advisorName: 'Camilo Ruiz' })).toStrictEqual({
        clarify: '¿A cuál «Camilo Ruiz» te refieres?',
        options: [
          { label: 'Camilo Ruiz · u2@redzy.test', query: { type: 'TEAM', period: HOY, assigneeId: 'u2' } },
          { label: `${otro} · u8@redzy.test`, query: { type: 'TEAM', period: HOY, assigneeId: 'u8' } },
        ],
      });
    });

    it('las opciones que chocan llevan el correo; las demás, solo el nombre', async () => {
      const { resolver } = setup({ equipo: [miembro('u2', 'Camilo Ruiz'), miembro('u3', 'Camilo Díaz'), miembro('u8', 'Camilo Ruiz')] });
      const r = await resolver({ type: 'TEAM', advisorName: 'Camilo' });
      expect((r as { options: { label: string }[] }).options.map((x) => x.label)).toStrictEqual(['Camilo Ruiz · u2@redzy.test', 'Camilo Díaz', 'Camilo Ruiz · u8@redzy.test']);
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

  describe('etiquetas que solo difieren en mayúsculas o tildes', () => {
    const VIPS = [{ id: 't1', name: 'VIP' }, { id: 't2', name: 'vip' }];

    it.each([
      ['vip', VIPS, 't2'],
      ['VIP', VIPS, 't1'],
      ['  vip ', VIPS, 't2'],
      ['Interes', [{ id: 't1', name: 'Interés' }, { id: 't2', name: 'Interes' }], 't2'],
    ])('«%s» escrita igual gana', async (tagName, etiquetas, tagId) => {
      const { resolver } = setup({ etiquetas });
      expect(await resolver({ type: 'CONTACTS', tagName })).toStrictEqual({ type: 'CONTACTS', tagId });
    });

    it('sin una escrita igual, pregunta cuál con una opción por etiqueta', async () => {
      const { resolver } = setup({ etiquetas: VIPS });
      const r = await resolver({ type: 'CONTACTS', status: 'NEW', tagName: 'Vip' });
      expect(r).toStrictEqual({
        clarify: '¿Cuál etiqueta «Vip»?',
        options: [
          { label: 'VIP', query: { type: 'CONTACTS', status: 'NEW', tagId: 't1' } },
          { label: 'vip', query: { type: 'CONTACTS', status: 'NEW', tagId: 't2' } },
        ],
      });
      for (const o of (r as { options: { query: ConsultaResuelta }[] }).options) valida(o.query);
    });

    it('si además hay dos asesores, ninguna opción pierde un filtro', async () => {
      const { resolver } = setup({ etiquetas: VIPS });
      const r = await resolver({ type: 'CONVERSATIONS', advisorName: 'Camilo', tagName: 'Vip' });
      const base = { type: 'CONVERSATIONS', period: HOY };
      expect(r).toStrictEqual({
        clarify: '¿A cuál te refieres?',
        options: [
          { label: 'Camilo Ruiz · VIP', query: { ...base, assigneeId: 'u2', tagId: 't1' } },
          { label: 'Camilo Ruiz · vip', query: { ...base, assigneeId: 'u2', tagId: 't2' } },
          { label: 'Camilo Díaz · VIP', query: { ...base, assigneeId: 'u3', tagId: 't1' } },
          { label: 'Camilo Díaz · vip', query: { ...base, assigneeId: 'u3', tagId: 't2' } },
        ],
      });
      for (const o of (r as { options: { query: ConsultaResuelta }[] }).options) valida(o.query);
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
      ['WHATSAPP', 'WhatsApp'],
      ['WEBCHAT', 'chat web'],
      ['INSTAGRAM', 'Instagram'],
      ['MESSENGER', 'Messenger'],
      ['TELEGRAM', 'Telegram'],
      ['TIKTOK', 'TikTok'],
    ] as const)('sin canales de %s lo dice', async (channel, nombre) => {
      const { resolver } = setup({ canales: [] });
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

    it('con 21 dice que no puede filtrar por ese tipo, sin recortar', async () => {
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

    it('el permiso sobre otro asesor va antes que el periodo', async () => {
      const { resolver } = setup({ role: 'ADVISOR' });
      expect(await resolver({ type: 'TEAM', advisorName: 'Camilo Ruiz', period: { kind: 'LAST_N_DAYS', days: 400 } })).toStrictEqual(SIN_PERMISO);
    });

    it('el rol va antes que el periodo: a quien no puede no se le habla del máximo', async () => {
      const { resolver } = setup({ role: 'ADVISOR' });
      expect(await resolver({ type: 'AI_ACTIVITY', period: { kind: 'LAST_N_DAYS', days: 400 } })).toStrictEqual(SIN_PERMISO);
    });
  });
});

// --- ejecutar ---

/** Martes 15 de diciembre de 2026, 10:00 en Bogotá. */
const AHORA = new Date('2026-12-15T15:00:00Z');
const MEDIANOCHE = new Date('2026-12-15T05:00:00Z');
const AYER = new Date('2026-12-14T05:00:00Z');
const HOY_HASTA_AHORA = { from: MEDIANOCHE, to: AHORA };
const AYER_ENTERO = { from: AYER, to: MEDIANOCHE };
const milisegundoAntes = (d: Date) => new Date(d.getTime() - 1);
const RECHAZO = 'No pude consultarlo. Intenta de nuevo.';

const chat = (id: string, name: string, awaitingSince: Date | null = null) => ({ id, status: 'OPEN', awaitingSince, person: { name } });
const fila = (userId: string, name: string, conversations = 1, wonValue = 0) => ({ userId, name, conversations, firstResponseMinutes: 5, wonCount: 0, wonValue });
const tarea = (id: string, dueAt: string, name: string) => ({ id, title: `Llamar ${id}`, dueAt: new Date(dueAt), person: { id: `p-${id}`, name } });
const cambio = (id: string) => ({ id, at: '2026-12-15T14:00:00.000Z', text: 'Creó la etiqueta VIP', actor: { name: 'Camilo Ruiz' } });
const informe = () => ({
  currency: 'COP',
  kpis: { newContacts: { value: 4 }, conversations: { value: 9 }, firstResponseMinutes: { value: 3 }, wonValue: { value: 1000, count: 2 } },
  funnel: [{ stageId: 's1', name: 'Nuevo', count: 2, value: 500 }],
  ai: { resolvedWithoutHuman: 6, handedOff: 1 },
  redzy: { tasksDone: 2 },
});

/** Al asesor lo limita cada servicio leyendo la cuenta en curso; estos dobles hacen lo mismo. */
const delAsesor = <T>(todos: T[], suyo: (x: T) => boolean) => (TenantContext.current().role === 'ADVISOR' ? todos.filter(suyo) : todos);

function preparar(o: { tareas?: TasksService } = {}) {
  const users = { listMembers: vi.fn(async () => ({ members: EQUIPO, invitations: [] })) };
  const tags = { list: vi.fn(async () => [{ id: 't1', name: 'Interesados' }]) };
  const channels = { list: vi.fn(async () => CANALES) };
  const tenancy = { zonaHorariaActual: vi.fn(async () => 'America/Bogota') };
  const chats = [{ ...chat('c1', 'Luisa Gómez', new Date('2026-12-15T14:00:00Z')), de: 'yo' }, { ...chat('c2', 'Carlos Pérez'), de: 'u2' }];
  const inbox = {
    listFiltered: vi.fn(async (_p: unknown) => {
      const items = delAsesor(chats, (c) => c.de === 'yo');
      return { total: items.length, items };
    }),
    activityInWindow: vi.fn(async (_p: unknown) => ({ wrote: 3, unanswered: 1, businessOnly: 2, importedOnly: 0 })),
    counts: vi.fn(async () => ({})),
  };
  const analytics = {
    overview: vi.fn(async (_r: unknown) => informe()),
    team: vi.fn(async (_r: unknown) => delAsesor([fila('u2', 'Camilo Ruiz', 5), fila('yo', 'Laura Gómez', 2)], (f) => f.userId === 'yo')),
  };
  const contactos = [{ id: 'p1', name: 'Luisa Gómez', de: 'yo' }, { id: 'p2', name: 'Carlos Pérez', de: 'u2' }];
  const identity = {
    list: vi.fn(async (p: { cursor?: string }) => {
      const items = delAsesor(contactos, (c) => c.de === 'yo');
      return { items, nextCursor: null as string | null, total: p.cursor ? null : (items.length as number | null) };
    }),
  };
  const seguimientos = [{ ...tarea('1', '2026-12-10T15:00:00Z', 'Luisa'), de: 'yo' }, { ...tarea('2', '2026-12-11T15:00:00Z', 'Carlos'), de: 'u2' }];
  const tasks = {
    counts: vi.fn(async () => ({ overdue: delAsesor(seguimientos, (t) => t.de === 'yo').length, today: 0, upcoming: 0 })),
    list: vi.fn(async (p: { bucket: string; skip?: number; take?: number }) =>
      p.bucket === 'overdue' ? delAsesor(seguimientos, (t) => t.de === 'yo').slice(p.skip ?? 0, (p.skip ?? 0) + (p.take ?? 200)) : [],
    ),
  };
  const audit = {
    listForAccount: vi.fn(async (_a: string, _f: unknown) => ({ items: [cambio('a1')], nextCursor: null as string | null })),
    countForAccount: vi.fn(async (_a: string, _f: unknown) => 1),
  };
  const service = new RedzyConsultasService(users as never, tags as never, channels as never, tenancy as never, inbox as never, analytics as never, identity as never, (o.tareas ?? tasks) as never, audit as never);
  const ejecutar = (q: ConsultaResuelta, cursor?: string, role: Rol = 'OWNER', accountId = 'acc-1') =>
    TenantContext.run({ userId: 'yo', accountId, role, isPlatformAdmin: false }, () => service.ejecutar(q, cursor));
  /** Ningún servicio de datos fue consultado. */
  const sinDatos = () => {
    for (const fn of [inbox.listFiltered, inbox.activityInWindow, inbox.counts, analytics.overview, analytics.team, identity.list, tasks.counts, tasks.list, audit.listForAccount, audit.countForAccount]) expect(fn).not.toHaveBeenCalled();
  };
  return { service, ejecutar, sinDatos, users, tags, channels, tenancy, inbox, analytics, identity, tasks, audit };
}

/** El cursor de «Ver más» de una respuesta. */
const siguiente = (r: RespuestaRedzy) => {
  expect(r.list?.more?.kind).toBe('page');
  return (r.list!.more as { cursor: string }).cursor;
};
const titulos = (r: RespuestaRedzy) => r.list?.items.map((i) => i.title);
const cifras = (r: RespuestaRedzy) => Object.fromEntries(r.figures.map((f) => [f.label, f.value]));
const codigo = (datos: unknown) => Buffer.from(JSON.stringify(datos)).toString('base64url');
const leer = (cursor: string) => JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown[];
/** Diez chats de doce: hay segunda página. */
const doce = () => ({ total: 12, items: Array.from({ length: 10 }, (_, i) => ({ ...chat(`c${i}`, `P${i}`), de: 'yo' })) });
const muchosAsesores = () => Array.from({ length: 12 }, (_, i) => fila(`m${i}`, `Asesor ${i}`, 1, 100 - i));
/** La huella que el servicio le pone al cursor de una consulta; las pruebas que la usan comprueban antes que se acepta. */
const huellaComo = (q: ConsultaResuelta) => createHash('sha256').update(JSON.stringify(['acc-1', Object.fromEntries(Object.entries(q).sort(([a], [b]) => a.localeCompare(b)))])).digest('base64url').slice(0, 16);

describe('ejecutar', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(AHORA);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('cada consulta llama al servicio dueño', () => {
    it('conversaciones de un periodo: actividad y lista de la misma ventana y los mismos filtros', async () => {
      const { ejecutar, inbox } = preparar();
      const q: ConsultaResuelta = { type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' }, assigneeId: 'u2', tagId: 't1', channelIds: ['w1', 'w2'] };
      const r = await ejecutar(q);
      expect(inbox.activityInWindow.mock.calls).toStrictEqual([[{ ...AYER_ENTERO, channelId: 'w1,w2', assigneeId: 'u2', tagId: 't1' }]]);
      expect(inbox.listFiltered.mock.calls).toStrictEqual([[{ view: undefined, inbound: AYER_ENTERO, channelId: 'w1,w2', assigneeId: 'u2', tagId: 't1', order: 'waiting', take: 10, skip: 0 }]]);
      expect(r.query).toStrictEqual(q);
      expect(r.sentence).toBe('Ayer a Camilo Ruiz le escribieron 3 personas por WhatsApp con la etiqueta «Interesados» y 1 sigue sin respuesta.');
      expect(cifras(r)).toStrictEqual({ 'Te escribieron': 3, 'Siguen sin respuesta': 1, 'Ya respondidas': 2 });
      expect(r.note).toContain('a 2 les escribió el negocio');
      expect(titulos(r)).toStrictEqual(['Luisa Gómez', 'Carlos Pérez']);
    });

    it('conversaciones sin periodo ni estado son las de hoy', async () => {
      const { ejecutar, inbox } = preparar();
      const r = await ejecutar({ type: 'CONVERSATIONS' });
      expect(inbox.activityInWindow.mock.calls[0][0]).toMatchObject(HOY_HASTA_AHORA);
      expect(inbox.listFiltered.mock.calls[0][0]).toMatchObject({ inbound: HOY_HASTA_AHORA });
      expect(r.periodLabel).toBe('hoy, martes 15 de diciembre');
    });

    it.each([
      ['UNANSWERED', 'unanswered'],
      ['UNREAD', 'unread'],
      ['OVERDUE', 'overdue'],
      ['UNASSIGNED', 'unassigned'],
      ['HANDOFF', 'handoff'],
    ] as const)('pendientes %s: la vista %s de la Bandeja, sin ventana', async (state, view) => {
      const { ejecutar, inbox } = preparar();
      const r = await ejecutar({ type: 'CONVERSATIONS', state });
      expect(inbox.listFiltered.mock.calls[0][0]).toStrictEqual({ view, inbound: undefined, channelId: undefined, assigneeId: undefined, tagId: undefined, order: 'waiting', take: 10, skip: 0 });
      expect(inbox.activityInWindow).not.toHaveBeenCalled();
      expect(r.sentence).toContain('2 chats');
      expect(r.periodLabel).toBeUndefined();
    });

    it('con estado y periodo: la vista dentro de la ventana, sin actividad', async () => {
      const { ejecutar, inbox } = preparar();
      await ejecutar({ type: 'CONVERSATIONS', state: 'UNANSWERED', period: { kind: 'YESTERDAY' } });
      expect(inbox.listFiltered.mock.calls[0][0]).toMatchObject({ view: 'unanswered', inbound: AYER_ENTERO });
      expect(inbox.activityInWindow).not.toHaveBeenCalled();
    });

    it('informe: overview con el rango del periodo', async () => {
      const { ejecutar, analytics } = preparar();
      const r = await ejecutar({ type: 'REPORT', period: { kind: 'RANGE', from: '2026-12-14', to: '2026-12-14' } });
      expect(analytics.overview.mock.calls).toStrictEqual([[AYER_ENTERO]]);
      expect(cifras(r)).toMatchObject({ 'Chats atendidos': 9, 'Contactos nuevos': 4, 'Tiempo de respuesta': '3 min' });
      expect(r.list).toMatchObject({ title: 'Embudo', total: 1 });
    });

    it.each(['REPORT', 'TEAM', 'AI_ACTIVITY', 'TEAM_ACTIVITY'] as const)('%s sin periodo es hoy', async (type) => {
      const { ejecutar, analytics, audit } = preparar();
      const r = await ejecutar({ type });
      expect(r.periodLabel).toBe('hoy, martes 15 de diciembre');
      if (type === 'TEAM_ACTIVITY') expect(audit.countForAccount.mock.calls[0][1]).toMatchObject({ from: MEDIANOCHE, to: milisegundoAntes(AHORA) });
      else expect((type === 'TEAM' ? analytics.team : analytics.overview).mock.calls[0][0]).toStrictEqual(HOY_HASTA_AHORA);
    });

    it('equipo: team con el rango', async () => {
      const { ejecutar, analytics } = preparar();
      const r = await ejecutar({ type: 'TEAM', period: { kind: 'YESTERDAY' } });
      expect(analytics.team.mock.calls).toStrictEqual([[AYER_ENTERO]]);
      expect(r.sentence).toBe('Ayer el equipo tuvo 7 conversaciones.');
      expect(titulos(r)).toStrictEqual(['Camilo Ruiz', 'Laura Gómez']);
    });

    it('equipo con un responsable: solo su fila', async () => {
      const { ejecutar } = preparar();
      const r = await ejecutar({ type: 'TEAM', assigneeId: 'u2' });
      expect(r.sentence).toBe('Hoy Camilo Ruiz tuvo 5 conversaciones.');
      expect(titulos(r)).toStrictEqual(['Camilo Ruiz']);
    });

    it('equipo con un responsable que no está en las cifras', async () => {
      const { ejecutar } = preparar();
      const r = await ejecutar({ type: 'TEAM', assigneeId: 'u3' });
      expect(r.sentence).toBe('Camilo Díaz no aparece en las cifras del equipo.');
      expect(r.list).toBeUndefined();
    });

    it('contactos: IdentityService con etiqueta, estado y búsqueda', async () => {
      const { ejecutar, identity } = preparar();
      const r = await ejecutar({ type: 'CONTACTS', tagId: 't1', status: 'NEW', search: 'lu' });
      expect(identity.list.mock.calls).toStrictEqual([[{ tagIds: ['t1'], statuses: ['NEW'], search: 'lu', take: 10, cursor: undefined }]]);
      expect(r.sentence).toBe('Encontré 2 con «lu» con la etiqueta «Interesados» con estado «Nuevo».');
      expect(r.list?.items[0]).toStrictEqual({ key: 'p1', kind: 'contact', title: 'Luisa Gómez', href: '/contactos/p1' });
    });

    it('contactos sin filtros no inventa ninguno', async () => {
      const { ejecutar, identity } = preparar();
      await ejecutar({ type: 'CONTACTS' });
      expect(identity.list.mock.calls).toStrictEqual([[{ tagIds: undefined, statuses: undefined, search: undefined, take: 10, cursor: undefined }]]);
    });

    it('seguimientos: conteos y los tres grupos, el más vencido primero', async () => {
      const { ejecutar, tasks } = preparar();
      const r = await ejecutar({ type: 'FOLLOWUPS' });
      expect(tasks.counts).toHaveBeenCalledTimes(1);
      // Con dos vencidos y nada más, solo se piden esos dos.
      expect(tasks.list.mock.calls).toStrictEqual([[{ bucket: 'overdue', skip: 0, take: 2 }]]);
      expect(cifras(r)).toStrictEqual({ Vencidos: 2, 'De hoy': 0, 'Próximos': 0 });
      expect(titulos(r)).toStrictEqual(['Luisa', 'Carlos']);
    });

    it.each([['OVERDUE', 'overdue'], ['TODAY', 'today'], ['UPCOMING', 'upcoming']] as const)('seguimientos %s: solo ese grupo', async (bucket, grupo) => {
      const { ejecutar, tasks } = preparar();
      tasks.counts.mockResolvedValue({ overdue: 3, today: 3, upcoming: 3 });
      await ejecutar({ type: 'FOLLOWUPS', bucket });
      expect(tasks.list.mock.calls).toStrictEqual([[{ bucket: grupo, skip: 0, take: 3 }]]);
    });

    it('actividad de la IA: las cifras salen de overview', async () => {
      const { ejecutar, analytics } = preparar();
      const r = await ejecutar({ type: 'AI_ACTIVITY', period: { kind: 'LAST_N_DAYS', days: 7 } });
      expect(analytics.overview.mock.calls).toStrictEqual([[{ from: new Date('2026-12-08T15:00:00Z'), to: AHORA }]]);
      expect(cifras(r)).toStrictEqual({ 'Resueltos por la IA': 6, 'Pasados a un asesor': 1, 'Tareas de Redzy': 2 });
    });

    it('actividad del equipo: la auditoría de la cuenta, sin filtrar por origen, con «to» un milisegundo antes', async () => {
      const { ejecutar, audit } = preparar();
      const r = await ejecutar({ type: 'TEAM_ACTIVITY', period: { kind: 'YESTERDAY' }, assigneeId: 'u2' }, undefined, 'ADMIN', 'acc-7');
      const filtro = { actorId: 'u2', from: AYER, to: milisegundoAntes(MEDIANOCHE) };
      expect(audit.countForAccount.mock.calls).toStrictEqual([['acc-7', filtro]]);
      expect(audit.listForAccount.mock.calls).toStrictEqual([['acc-7', { ...filtro, cursor: undefined, take: 10 }]]);
      expect(r.sentence).toBe('Ayer Camilo Ruiz hizo 1 cambio.');
      expect(titulos(r)).toStrictEqual(['Creó la etiqueta VIP']);
    });

    it('resumen del día: actividad, seguimientos e informe de hoy', async () => {
      const { ejecutar, inbox, tasks, analytics } = preparar();
      const r = await ejecutar({ type: 'DAY_SUMMARY' });
      expect(inbox.activityInWindow.mock.calls).toStrictEqual([[HOY_HASTA_AHORA]]);
      expect(analytics.overview.mock.calls).toStrictEqual([[HOY_HASTA_AHORA]]);
      expect(tasks.counts).toHaveBeenCalledTimes(1);
      expect(cifras(r)).toMatchObject({ 'Te escribieron': 3, 'Siguen sin respuesta': 1, 'Seguimientos vencidos': 2, 'Seguimientos de hoy': 0, 'Contactos nuevos': 4 });
      expect(r.figures).toHaveLength(6);
      expect(r.periodLabel).toBe('hoy, martes 15 de diciembre');
    });

    it('la ventana usa la zona horaria de la cuenta', async () => {
      const { ejecutar, tenancy, analytics } = preparar();
      tenancy.zonaHorariaActual.mockResolvedValue('Europe/Madrid');
      await ejecutar({ type: 'REPORT' });
      expect(analytics.overview.mock.calls[0][0]).toStrictEqual({ from: new Date('2026-12-14T23:00:00Z'), to: AHORA });
    });
  });

  describe('el asesor que no nombra a nadie solo ve lo suyo: lo limitan los servicios', () => {
    it('conversaciones', async () => {
      const { ejecutar, inbox } = preparar();
      const r = await ejecutar({ type: 'CONVERSATIONS' }, undefined, 'ADVISOR');
      expect(inbox.listFiltered.mock.calls[0][0]).toMatchObject({ assigneeId: undefined });
      expect(inbox.activityInWindow.mock.calls[0][0]).toMatchObject({ assigneeId: undefined });
      expect(titulos(r)).toStrictEqual(['Luisa Gómez']);
      expect(r.note).toBeUndefined();
      expect(r.chips.map((c) => c.query.type)).not.toContain('TEAM');
    });

    it('seguimientos', async () => {
      const { ejecutar } = preparar();
      const r = await ejecutar({ type: 'FOLLOWUPS' }, undefined, 'ADVISOR');
      expect(titulos(r)).toStrictEqual(['Luisa']);
      expect(cifras(r)).toMatchObject({ Vencidos: 1 });
    });

    it('contactos', async () => {
      const { ejecutar } = preparar();
      const r = await ejecutar({ type: 'CONTACTS' }, undefined, 'ADVISOR');
      expect(titulos(r)).toStrictEqual(['Luisa Gómez']);
      expect(r.sentence).toBe('Tienes 1 contacto.');
    });

    it('equipo', async () => {
      const { ejecutar } = preparar();
      const r = await ejecutar({ type: 'TEAM' }, undefined, 'ADVISOR');
      expect(titulos(r)).toStrictEqual(['Laura Gómez']);
      expect(r.sentence).toBe('Hoy tuviste 2 conversaciones.');
    });
  });

  describe('rol', () => {
    it.each<[string, ConsultaResuelta, Rol]>([
      ['el observador', { type: 'CONVERSATIONS' }, 'VIEWER'],
      ['el observador con el resumen', { type: 'DAY_SUMMARY' }, 'VIEWER'],
      ['un asesor con la actividad de la IA', { type: 'AI_ACTIVITY' }, 'ADVISOR'],
      ['un asesor con la actividad del equipo', { type: 'TEAM_ACTIVITY' }, 'ADVISOR'],
      ['un gerente con la actividad del equipo', { type: 'TEAM_ACTIVITY' }, 'MANAGER'],
      ['un asesor con sin asignar', { type: 'CONVERSATIONS', state: 'UNASSIGNED' }, 'ADVISOR'],
      ['un asesor con conversaciones de otro', { type: 'CONVERSATIONS', assigneeId: 'u2' }, 'ADVISOR'],
      ['un asesor con el equipo de otro', { type: 'TEAM', assigneeId: 'u2' }, 'ADVISOR'],
      ['un asesor con un id que no existe', { type: 'TEAM', assigneeId: 'fantasma' }, 'ADVISOR'],
      ['un asesor con un informe con el id de otro', { type: 'REPORT', assigneeId: 'u2' }, 'ADVISOR'],
    ])('%s no puede y no se consulta nada', async (_caso, q, role) => {
      const { ejecutar, sinDatos, users } = preparar();
      await expect(ejecutar(q, undefined, role)).rejects.toMatchObject({ status: 403, message: 'Tu rol no permite ver esto.' });
      expect(users.listMembers).not.toHaveBeenCalled();
      sinDatos();
    });

    it('el asesor puede con su propio id', async () => {
      const { ejecutar, inbox } = preparar();
      await ejecutar({ type: 'CONVERSATIONS', assigneeId: 'yo' }, undefined, 'ADVISOR');
      expect(inbox.listFiltered.mock.calls[0][0]).toMatchObject({ assigneeId: 'yo' });
    });
  });

  describe('ids que no son de la cuenta', () => {
    it.each<[string, ConsultaResuelta]>([
      ['un responsable ajeno', { type: 'CONVERSATIONS', assigneeId: 'ajeno' }],
      ['un responsable inactivo', { type: 'TEAM', assigneeId: 'u5' }],
      ['un responsable ajeno en la actividad', { type: 'TEAM_ACTIVITY', assigneeId: 'ajeno' }],
      ['dos responsables pegados con coma', { type: 'CONVERSATIONS', assigneeId: 'u2,u3' }],
      ['una etiqueta ajena', { type: 'CONVERSATIONS', tagId: 'ajena' }],
      ['una etiqueta ajena en contactos', { type: 'CONTACTS', tagId: 'ajena' }],
      ['un canal ajeno', { type: 'CONVERSATIONS', channelIds: ['ajeno'] }],
      ['un canal ajeno entre propios', { type: 'CONVERSATIONS', channelIds: ['w1', 'ajeno'] }],
    ])('%s: 404 y no se consulta nada', async (_caso, q) => {
      const { ejecutar, sinDatos } = preparar();
      await expect(ejecutar(q)).rejects.toMatchObject({ status: 404, message: RECHAZO });
      sinDatos();
    });
  });

  describe('qué filtros admite cada tema', () => {
    const VALORES: Required<Omit<ConsultaResuelta, 'type'>> = { period: HOY, state: 'UNREAD', assigneeId: 'u2', tagId: 't1', channelIds: ['w1'], status: 'NEW', search: 'ana', bucket: 'TODAY' };
    const ADMITE: Record<ConsultaResuelta['type'], string[]> = {
      CONVERSATIONS: ['period', 'state', 'assigneeId', 'tagId', 'channelIds'],
      REPORT: ['period'],
      TEAM: ['period', 'assigneeId'],
      CONTACTS: ['tagId', 'status', 'search'],
      FOLLOWUPS: ['bucket'],
      AI_ACTIVITY: ['period'],
      TEAM_ACTIVITY: ['period', 'assigneeId'],
      DAY_SUMMARY: [],
    };
    const campos = Object.keys(consultaResueltaSchema.shape).filter((c) => c !== 'type') as (keyof typeof VALORES)[];
    const casos = consultaResueltaSchema.shape.type.options.flatMap((type) => campos.map((campo) => ({ type, campo, admitido: ADMITE[type].includes(campo) })));

    it('la tabla de la prueba cubre todos los campos del esquema', () => {
      expect(Object.keys(VALORES).sort()).toStrictEqual([...campos].sort());
    });

    it.each(casos)('$type con $campo · admitido: $admitido', async ({ type, campo, admitido }) => {
      const { ejecutar, sinDatos } = preparar();
      const r = ejecutar({ type, [campo]: VALORES[campo] });
      if (admitido) return await expect(r).resolves.toMatchObject({ query: { type } });
      await expect(r).rejects.toMatchObject({ status: 400, message: RECHAZO });
      sinDatos();
    });
  });

  describe('consultas que resolver no arma', () => {
    it('canales de dos tipos distintos: la frase solo podría nombrar uno', async () => {
      const { ejecutar, sinDatos } = preparar();
      await expect(ejecutar({ type: 'CONVERSATIONS', channelIds: ['w1', 'i1'] })).rejects.toMatchObject({ status: 400, message: RECHAZO });
      sinDatos();
    });

    it.each<ConsultaResuelta>([
      { type: 'REPORT', assigneeId: 'u2' },
      { type: 'REPORT', tagId: 't1' },
      { type: 'TEAM', channelIds: ['w1'] },
      { type: 'CONTACTS', period: HOY },
      { type: 'CONTACTS', assigneeId: 'u2' },
      { type: 'FOLLOWUPS', period: HOY },
      { type: 'DAY_SUMMARY', period: { kind: 'YESTERDAY' } },
      { type: 'AI_ACTIVITY', state: 'UNREAD' },
      { type: 'CONVERSATIONS', search: 'ana' },
    ])('un filtro que el tema no tiene no se ignora: %o', async (q) => {
      const { ejecutar, sinDatos } = preparar();
      await expect(ejecutar(q)).rejects.toMatchObject({ status: 400, message: RECHAZO });
      sinDatos();
    });

    it('más de 366 días: el máximo, sin consultar', async () => {
      const { ejecutar, sinDatos } = preparar();
      await expect(ejecutar({ type: 'REPORT', period: { kind: 'LAST_N_DAYS', days: 367 } })).rejects.toMatchObject({ status: 400, message: 'Puedo mirar hasta 12 meses. Dime un periodo más corto.' });
      sinDatos();
    });
  });

  describe('«Ver más»', () => {
    it('conversaciones: el cursor salta los 10 ya vistos y se termina con la última página', async () => {
      const { ejecutar, inbox } = preparar();
      inbox.listFiltered.mockResolvedValue(doce());
      const q: ConsultaResuelta = { type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' } };
      const cursor = siguiente(await ejecutar(q));
      inbox.listFiltered.mockResolvedValue({ total: 12, items: [] });
      const segunda = await ejecutar(q, cursor);
      expect(inbox.listFiltered.mock.calls[1][0]).toMatchObject({ skip: 10, take: 10 });
      expect(segunda.list?.more).toBeUndefined();
    });

    it.each([[20, false], [21, true]])('con %i chats, ¿hay tercera página? %s', async (total, hayTercera) => {
      const { ejecutar, inbox } = preparar();
      inbox.listFiltered.mockResolvedValue({ ...doce(), total });
      const q: ConsultaResuelta = { type: 'CONVERSATIONS' };
      const segunda = await ejecutar(q, siguiente(await ejecutar(q)));
      expect(!!segunda.list?.more).toBe(hayTercera);
    });

    it('con estado y periodo: la página siguiente sigue en la vista y la ventana', async () => {
      const { ejecutar, inbox } = preparar();
      inbox.listFiltered.mockResolvedValue(doce());
      const q: ConsultaResuelta = { type: 'CONVERSATIONS', state: 'UNANSWERED', period: { kind: 'YESTERDAY' } };
      await ejecutar(q, siguiente(await ejecutar(q)));
      expect(inbox.listFiltered.mock.calls[1][0]).toMatchObject({ view: 'unanswered', inbound: AYER_ENTERO, skip: 10 });
    });

    it('equipo con empates: el orden no depende de cómo lleguen, y «Ver más» no repite ni pierde a nadie', async () => {
      const { ejecutar, analytics } = preparar();
      // Primero el que más vendió; los demás empatan en ventas. Dos se llaman igual: decide el id.
      const todos = [fila('z', 'Zoe', 1, 50), fila('b2', 'Beto', 1), fila('b1', 'Beto', 1), ...Array.from({ length: 9 }, (_, i) => fila(`a${i}`, `Ana ${i}`, 1)), fila('e', 'Álvaro', 1)];
      analytics.team.mockResolvedValueOnce(todos).mockResolvedValueOnce([...todos.slice(3), ...todos.slice(0, 3)]);
      const primera = await ejecutar({ type: 'TEAM' });
      const segunda = await ejecutar({ type: 'TEAM' }, siguiente(primera));
      const claves = [...primera.list!.items, ...segunda.list!.items].map((i) => i.key);
      expect(claves).toStrictEqual(['z', 'e', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'b1', 'b2']);
    });

    it('con 10 justos no hay «Ver más»', async () => {
      const { ejecutar, inbox } = preparar();
      inbox.listFiltered.mockResolvedValue({ ...doce(), total: 10 });
      expect((await ejecutar({ type: 'CONVERSATIONS' })).list?.more).toBeUndefined();
    });

    it('las llaves en otro orden son la misma consulta', async () => {
      const { ejecutar, inbox } = preparar();
      inbox.listFiltered.mockResolvedValue(doce());
      const cursor = siguiente(await ejecutar({ type: 'CONVERSATIONS', period: { kind: 'RANGE', from: '2026-12-01', to: '2026-12-02' }, tagId: 't1' }));
      await ejecutar({ tagId: 't1', period: { to: '2026-12-02', from: '2026-12-01', kind: 'RANGE' }, type: 'CONVERSATIONS' }, cursor);
      expect(inbox.listFiltered.mock.calls[1][0]).toMatchObject({ skip: 10 });
    });

    it('equipo: de 10 en 10', async () => {
      const { ejecutar, analytics } = preparar();
      analytics.team.mockResolvedValue(muchosAsesores());
      const primera = await ejecutar({ type: 'TEAM' });
      const segunda = await ejecutar({ type: 'TEAM' }, siguiente(primera));
      expect(titulos(primera)).toHaveLength(10);
      expect(titulos(segunda)).toStrictEqual(['Asesor 10', 'Asesor 11']);
      expect(segunda.list?.more).toBeUndefined();
    });

    it('contactos: el cursor lleva el total de la primera página', async () => {
      const { ejecutar, identity } = preparar();
      identity.list.mockResolvedValueOnce({ items: [{ id: 'p1', name: 'Luisa Gómez', de: 'yo' }], nextCursor: 'p10', total: 25 });
      identity.list.mockResolvedValueOnce({ items: [{ id: 'p11', name: 'Ana', de: 'yo' }], nextCursor: 'p20', total: null });
      identity.list.mockResolvedValueOnce({ items: [{ id: 'p21', name: 'Eva', de: 'yo' }], nextCursor: null, total: null });
      const q: ConsultaResuelta = { type: 'CONTACTS', search: 'a' };
      const segunda = await ejecutar(q, siguiente(await ejecutar(q)));
      const tercera = await ejecutar(q, siguiente(segunda));
      expect(identity.list.mock.calls.map((c) => c[0].cursor)).toStrictEqual([undefined, 'p10', 'p20']);
      for (const r of [segunda, tercera]) {
        expect(r.sentence).toBe('Encontré 25 con «a».');
        expect(r.list?.total).toBe(25);
      }
    });

    it('actividad del equipo: el cursor de la auditoría viaja dentro y cabe en el esquema', async () => {
      const { ejecutar, audit } = preparar();
      const deLaAuditoria = Buffer.from('2026-12-15T14:00:00.000Z|cmg1234567890abcdefghijkl').toString('base64url');
      audit.listForAccount.mockResolvedValueOnce({ items: [cambio('a1')], nextCursor: deLaAuditoria });
      audit.countForAccount.mockResolvedValue(11);
      const cursor = siguiente(await ejecutar({ type: 'TEAM_ACTIVITY' }));
      expect(consultarSchema.parse({ query: { type: 'TEAM_ACTIVITY' }, cursor }).cursor).toBe(cursor);
      await ejecutar({ type: 'TEAM_ACTIVITY' }, cursor);
      expect(audit.listForAccount.mock.calls[1][1]).toMatchObject({ cursor: deLaAuditoria });
    });

    it('el cursor no lleva lo buscado ni datos de personas', async () => {
      const { ejecutar, identity } = preparar();
      identity.list.mockResolvedValue({ items: [{ id: 'p1', name: 'Luisa Gómez', de: 'yo' }], nextCursor: 'p10', total: 25 });
      const cursor = siguiente(await ejecutar({ type: 'CONTACTS', search: '3001234567' }));
      expect(leer(cursor)).toStrictEqual([expect.stringMatching(/^[\w-]{16}$/), 'p10', 25]);
    });

    it('el cursor de otra consulta o de otra cuenta se rechaza', async () => {
      const { ejecutar, inbox, sinDatos } = preparar();
      inbox.listFiltered.mockResolvedValue(doce());
      const cursor = siguiente(await ejecutar({ type: 'CONVERSATIONS' }));
      vi.clearAllMocks();
      for (const intento of [
        () => ejecutar({ type: 'CONVERSATIONS', period: { kind: 'YESTERDAY' } }, cursor),
        () => ejecutar({ type: 'CONVERSATIONS', tagId: 't1' }, cursor),
        () => ejecutar({ type: 'TEAM' }, cursor),
        () => ejecutar({ type: 'CONVERSATIONS' }, cursor, 'OWNER', 'acc-2'),
      ]) await expect(intento()).rejects.toMatchObject({ status: 400, message: RECHAZO });
      sinDatos();
    });

    it.each(['', 'basura', codigo('texto'), codigo(null), codigo({}), codigo([])])('un cursor mal formado se rechaza: «%s»', async (cursor) => {
      const { ejecutar, sinDatos } = preparar();
      await expect(ejecutar({ type: 'CONVERSATIONS' }, cursor)).rejects.toMatchObject({ status: 400, message: RECHAZO });
      sinDatos();
    });

    it.each<[string, ConsultaResuelta, unknown[]]>([
      ['una posición que no es texto', { type: 'CONVERSATIONS' }, [10]],
      ['una posición negativa', { type: 'CONVERSATIONS' }, ['-10']],
      ['una posición que no es número', { type: 'TEAM' }, ['p10']],
      ['una posición vacía', { type: 'TEAM_ACTIVITY' }, ['']],
      ['contactos sin total', { type: 'CONTACTS' }, ['p10']],
      ['contactos con total que no es número', { type: 'CONTACTS' }, ['p10', '25']],
      ['contactos con total negativo', { type: 'CONTACTS' }, ['p10', -1]],
    ])('con la huella buena pero %s, se rechaza', async (_caso, q, resto) => {
      const { ejecutar, inbox, identity, audit, analytics, sinDatos } = preparar();
      inbox.listFiltered.mockResolvedValue(doce());
      identity.list.mockResolvedValue({ items: [{ id: 'p1', name: 'Luisa', de: 'yo' }], nextCursor: 'p10', total: 25 });
      audit.listForAccount.mockResolvedValue({ items: [cambio('a1')], nextCursor: 'x' });
      analytics.team.mockResolvedValue(muchosAsesores());
      const [huella] = leer(siguiente(await ejecutar(q)));
      vi.clearAllMocks();
      await expect(ejecutar(q, codigo([huella, ...resto]))).rejects.toMatchObject({ status: 400, message: RECHAZO });
      sinDatos();
    });

    it.each<ConsultaResuelta>([{ type: 'REPORT' }, { type: 'AI_ACTIVITY' }, { type: 'DAY_SUMMARY' }, { type: 'CONVERSATIONS', state: 'UNANSWERED' }])(
      'lo que no tiene «Ver más» no admite cursor, aunque traiga la huella buena: %o',
      async (q) => {
        const { ejecutar, sinDatos } = preparar();
        // Control: una huella armada así se acepta donde sí hay «Ver más»; el rechazo de abajo no es por la huella.
        await expect(ejecutar({ type: 'TEAM' }, codigo([huellaComo({ type: 'TEAM' }), '10']))).resolves.toMatchObject({ query: { type: 'TEAM' } });
        vi.clearAllMocks();
        await expect(ejecutar(q, codigo([huellaComo(q), '10']))).rejects.toMatchObject({ status: 400, message: RECHAZO });
        sinDatos();
      },
    );
  });

  describe('enlaces', () => {
    it.each([
      ['UNANSWERED', 'sin-responder'],
      ['UNREAD', 'no-leidas'],
      ['OVERDUE', 'vencidas'],
      ['UNASSIGNED', 'sin-asignar'],
      ['HANDOFF', 'requiere-asesor'],
    ] as const)('pendientes %s con más de 10: la Bandeja en %s con sus filtros', async (state, vista) => {
      const { ejecutar, inbox } = preparar();
      inbox.listFiltered.mockResolvedValue({ total: 11, items: [] });
      const r = await ejecutar({ type: 'CONVERSATIONS', state, assigneeId: 'u2', tagId: 't1', channelIds: ['w1', 'w2'] });
      expect(r.list?.more).toStrictEqual({ kind: 'link', label: 'Ver los 11 en la Bandeja', href: `/bandeja?vista=${vista}&responsable=u2&etiqueta=t1&canal=w1,w2` });
    });

    it('sin filtros no lleva parámetros vacíos', async () => {
      const { ejecutar, inbox } = preparar();
      inbox.listFiltered.mockResolvedValue({ total: 11, items: [] });
      expect((await ejecutar({ type: 'CONVERSATIONS', state: 'UNANSWERED' })).list?.more).toMatchObject({ href: '/bandeja?vista=sin-responder' });
    });

    it.each(['REPORT', 'TEAM', 'AI_ACTIVITY'] as const)('%s enlaza a Informes solo en hoy, 7 y 30 días', async (type) => {
      const { ejecutar } = preparar();
      for (const period of [undefined, HOY, { kind: 'LAST_N_DAYS', days: 7 }, { kind: 'LAST_N_DAYS', days: 30 }] as const) {
        expect((await ejecutar({ type, ...(period && { period }) })).link).toStrictEqual({ label: 'Ver el informe completo', href: '/informes' });
      }
      for (const period of [{ kind: 'YESTERDAY' }, { kind: 'THIS_WEEK' }, { kind: 'LAST_N_DAYS', days: 8 }] as const) {
        expect((await ejecutar({ type, period })).link).toBeUndefined();
      }
    });
  });
});

// --- Seguimientos por páginas, con el servicio de tareas de verdad ---

interface Tarea {
  id: string;
  title: string;
  dueAt: Date;
  personId: null;
  person: null;
}

/**
 * `TasksService` sobre una tabla en memoria que filtra, ordena y corta como la base. Lo que el orden pedido no decide
 * sale cada vez en un orden distinto, como puede pasar en la base.
 */
function servicioDeTareas(filas: Tarea[]) {
  type Fechas = { lt?: Date; gte?: Date };
  const cumplen = (dueAt: Fechas) => filas.filter((t) => (!dueAt.lt || t.dueAt < dueAt.lt) && (!dueAt.gte || t.dueAt >= dueAt.gte));
  let vuelta = 0;
  const task = {
    count: vi.fn(async (a: { where: { dueAt: Fechas } }) => cumplen(a.where.dueAt).length),
    findMany: vi.fn(async (a: { where: { dueAt: Fechas }; orderBy: object | object[]; take: number; skip?: number }) => {
      const orden = [a.orderBy].flat().map((o) => Object.keys(o)[0] as 'dueAt' | 'id');
      const todas = cumplen(a.where.dueAt);
      if (vuelta++ % 2) todas.reverse();
      todas.sort((x, y) => orden.reduce((r, c) => r || (x[c] < y[c] ? -1 : x[c] > y[c] ? 1 : 0), 0));
      return todas.slice(a.skip ?? 0, (a.skip ?? 0) + a.take);
    }),
  };
  const service = new TasksService({ task } as never, {} as never, {} as never, {} as never, {} as never, { zonaHorariaActual: async () => 'America/Bogota' } as never);
  const list = vi.spyOn(service, 'list');
  return { service, list };
}

/** Vencidos, de hoy y próximos, en ese orden de vencimiento, con empates de a tres. */
function tabla(vencidos: number, deHoy: number, proximos: number): Tarea[] {
  const grupo = (letra: string, cuantos: number, desde: string) =>
    Array.from({ length: cuantos }, (_, i) => ({ id: `${letra}${String(i).padStart(3, '0')}`, title: 'Llamar', dueAt: new Date(new Date(desde).getTime() + Math.floor(i / 3) * 1000), personId: null, person: null }));
  return [...grupo('a', vencidos, '2026-12-01T15:00:00Z'), ...grupo('b', deHoy, '2026-12-15T20:00:00Z'), ...grupo('c', proximos, '2026-12-20T15:00:00Z')];
}

describe('ejecutar · seguimientos por páginas', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(AHORA);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Toca «Ver más» hasta que no lo haya. */
  async function recorrer(filas: Tarea[], q: ConsultaResuelta) {
    const tareas = servicioDeTareas(filas);
    const { ejecutar } = preparar({ tareas: tareas.service });
    const claves: string[] = [];
    const totales = new Set<number | null>();
    let cursor: string | undefined;
    do {
      const r = await ejecutar(q, cursor);
      claves.push(...(r.list?.items.map((i) => i.key) ?? []));
      totales.add(r.list?.total ?? null);
      expect(r.list?.items.length).toBeLessThanOrEqual(10);
      cursor = r.list?.more?.kind === 'page' ? r.list.more.cursor : undefined;
    } while (cursor && claves.length <= filas.length);
    return { claves, totales: [...totales], list: tareas.list };
  }
  const ids = (filas: Tarea[], letra = '') => filas.filter((t) => t.id.startsWith(letra)).map((t) => t.id);

  it.each<[string, number, number, number]>([
    ['201 vencidos', 201, 0, 0],
    ['250 vencidos, 3 de hoy y 2 próximos', 250, 3, 2],
    ['una página que toca los tres grupos', 8, 1, 4],
    ['sin vencidos', 0, 7, 6],
  ])('%s: se ven todos, en orden, sin repetir ni saltar', async (_caso, vencidos, deHoy, proximos) => {
    const filas = tabla(vencidos, deHoy, proximos);
    const r = await recorrer(filas, { type: 'FOLLOWUPS' });
    expect(r.claves).toStrictEqual(ids(filas));
    expect(r.totales).toStrictEqual([filas.length]);
  });

  it.each([
    ['OVERDUE', 'a'],
    ['TODAY', 'b'],
    ['UPCOMING', 'c'],
  ] as const)('con el grupo %s pedido, solo ese y entero', async (bucket, letra) => {
    const filas = tabla(213, 205, 207);
    const r = await recorrer(filas, { type: 'FOLLOWUPS', bucket });
    expect(r.claves).toStrictEqual(ids(filas, letra));
  });

  it('pide solo lo de la página: de cada grupo, lo que le toca', async () => {
    const r = await recorrer(tabla(8, 1, 4), { type: 'FOLLOWUPS' });
    expect(r.list.mock.calls.map(([p]) => p)).toStrictEqual([
      { bucket: 'overdue', skip: 0, take: 8 },
      { bucket: 'today', skip: 0, take: 1 },
      { bucket: 'upcoming', skip: 0, take: 1 },
      { bucket: 'upcoming', skip: 1, take: 3 },
    ]);
  });
});

describe('Redzy · plan Básico (R1)', () => {
  const SIN_SEGUIMIENTOS = 'Los seguimientos no están incluidos en tu plan.';
  const SIN_EMBUDO = 'El embudo no está incluido en tu plan.';
  const enBasico = <T>(fn: () => Promise<T>, role: Rol = 'OWNER') => TenantContext.run({ userId: 'yo', accountId: 'acc-1', role, isPlatformAdmin: false, basico: true }, fn);
  const armar = () => {
    const p = preparar();
    p.analytics.overview.mockResolvedValue({ ...informe(), signals: [{ tagId: 't1', name: 'Quiere comprar', color: '#fff', people: 3 }, { tagId: 't2', name: 'Reclamo', color: '#000', people: 0 }] } as never);
    const resolver = (q: unknown) => enBasico(() => (p as unknown as { service: RedzyConsultasService }).service.resolver(q as never));
    return { ...p, resolver, consultar: (q: ConsultaResuelta) => enBasico(() => (p as unknown as { service: RedzyConsultasService }).service.ejecutar(q)) };
  };

  it('no propone seguimientos ni filtros por estado: dice que el plan no los incluye', async () => {
    const { resolver } = armar();
    expect(await resolver({ type: 'FOLLOWUPS' })).toEqual({ denied: SIN_SEGUIMIENTOS });
    expect(await resolver({ type: 'CONTACTS', status: 'CUSTOMER' })).toEqual({ denied: SIN_EMBUDO });
  });

  it('tampoco los ejecuta si le llegan desde un atajo viejo, y no consulta nada', async () => {
    const { consultar, sinDatos } = armar();
    await expect(consultar({ type: 'FOLLOWUPS' })).rejects.toThrow(SIN_SEGUIMIENTOS);
    await expect(consultar({ type: 'CONTACTS', status: 'NEW' })).rejects.toThrow(SIN_EMBUDO);
    sinDatos();
  });

  it('el informe trae lo mismo que Informes en ese plan: sin ventas ni embudo, con lo que detectó la IA', async () => {
    const { consultar } = armar();
    const r = await consultar({ type: 'REPORT', period: { kind: 'THIS_WEEK' } });
    expect(r.figures.map((f) => [f.label, f.value])).toEqual([['Chats atendidos', 9], ['Contactos nuevos', 4], ['Tiempo de respuesta', '3 min'], ['Resueltos por la IA', 6]]);
    expect(r.list).toMatchObject({ title: 'Lo que detectó la IA', total: 1, items: [{ title: 'Quiere comprar', detail: '3 personas' }] });
    expect(JSON.stringify(r)).not.toMatch(/venta|embudo|oportunidad/i);
  });

  it('las cifras del equipo no cuentan ventas y van por conversaciones', async () => {
    const { consultar } = armar();
    const r = await consultar({ type: 'TEAM', period: { kind: 'THIS_WEEK' } });
    expect(r.list!.items.map((i) => i.title)).toEqual(['Camilo Ruiz', 'Laura Gómez']);
    expect(JSON.stringify(r)).not.toMatch(/venta/i);
  });

  it('el resumen del día no nombra seguimientos ni ventas, ni los ofrece', async () => {
    const { consultar } = armar();
    const r = await consultar({ type: 'DAY_SUMMARY' });
    expect(r.figures.map((f) => f.label)).toHaveLength(4);
    expect(r.figures.map((f) => f.label).slice(2)).toEqual(['Contactos nuevos', 'Resueltos por la IA']);
    expect(r.chips!.map((c) => c.label)).toEqual(['Sin responder', 'Esta semana']);
    expect(JSON.stringify(r)).not.toMatch(/seguimiento|venta/i);
  });

  it('a un asesor no le inventa un cero en lo que resolvió la IA: Informes tampoco se lo muestra', async () => {
    const p = preparar();
    p.analytics.overview.mockResolvedValue({ ...informe(), ai: null, signals: [] } as never);
    const service = (p as unknown as { service: RedzyConsultasService }).service;
    const consultar = (q: ConsultaResuelta) => enBasico(() => service.ejecutar(q), 'ADVISOR');
    const semana = await consultar({ type: 'REPORT', period: { kind: 'THIS_WEEK' } });
    const dia = await consultar({ type: 'DAY_SUMMARY' });
    expect(semana.figures.map((f) => f.label)).toEqual(['Chats atendidos', 'Contactos nuevos', 'Tiempo de respuesta']);
    expect(JSON.stringify([semana, dia])).not.toContain('Resueltos por la IA');
  });

  it('los contactos no ofrecen filtrar por etapa de venta', async () => {
    const { consultar } = armar();
    const r = await consultar({ type: 'CONTACTS' });
    expect(r.chips ?? []).toEqual([]);
  });
});
