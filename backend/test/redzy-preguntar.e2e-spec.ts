/**
 * Redzy preguntar (T014) de punta a punta: HTTP real, base de pruebas real y el proveedor de IA de prueba.
 *
 * Todo vive en dos cuentas que crea la propia prueba (agencia, usuarios, canales, contactos y chats), así las cifras son
 * exactas sin depender de la demo; además se comparan con lo que hay en la base. La agencia y los correos llevan una marca:
 * todo se borra al terminar y, si una corrida se cortó, también antes de la siguiente.
 *
 * La IA se observa en la puerta de salida: se espía `call` de cada proveedor registrado. Solo responde el de prueba; a los
 * demás se les quita la llave y, si aun así los llamaran, la prueba los corta. Ninguna frase sale de la máquina.
 *
 * Límites de ritmo (por minuto y por dirección, sumando a todos los usuarios): `pedir` 20 y `consultar` 60. Este archivo
 * hace 18 `pedir`: quien agregue uno más debe contar.
 *
 * Se corre el archivo entero: algunas pruebas usan lo que dejan las anteriores, así que una sola con `-t` puede fallar.
 * El alcance del asesor en «Ventas» y «Tiempo de respuesta» del informe lo cubre `redzy-datos.e2e-spec.ts`; aquí no hay datos de eso.
 */
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { startOfDayInZone } from '../src/common/time/dia-en-zona.js';
import type { AccountRole } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { AI_PROVIDERS, AiProviderError, type AiCallInput, type AiProvider } from '../src/modules/ai/providers/ai-provider.js';
import { PasswordService } from '../src/modules/auth/password.service.js';
import type { ConsultaResuelta, PlanRedzy, RespuestaRedzy } from '../src/modules/redzy/redzy.schemas.js';
import { bootstrapAccountDefaults } from '../src/modules/tenancy/account-bootstrap.service.js';

const DIA = 86_400_000;
const HORA = 3_600_000;
const ZONA = 'America/Bogota';
const PREFIJO = 'redzy-t14-';
const SUFIJO = `${PREFIJO}${Date.now().toString(36)}`;
/** Va en cada mensaje, resumen y vista previa de los chats: no puede aparecer en nada de lo que se le manda a la IA. */
const PRIVADO = 'privado-t14';
const SIN_PERMISO = 'Tu rol no permite ver esto.';
const NO_SE_PUDO = 'No pude consultarlo. Intenta de nuevo.';
const ZORAIDA = 'Zoraida Quintanilla';
const TELEFONO_DE_ZORAIDA = '+57 311 555 0142';

interface Sesion { token: string; userId: string; accountId: string }
interface Llamada { proveedor: string; system: string; messages: AiCallInput['messages'] }
interface DatosDeChat {
  nombre: string;
  asesor: string | null;
  at: Date;
  /** Nadie le ha contestado. */
  espera?: boolean;
  /** Solo el negocio escribió: la persona no. */
  soloNegocio?: boolean;
  telefono?: string;
}

describe('Redzy preguntar · de punta a punta por HTTP (T014)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  let duena: Sesion;
  let gerente: Sesion;
  let asesor: Sesion;
  let observador: Sesion;
  let otra: Sesion;
  /** El otro «Camilo» de la primera cuenta. */
  let camiloPardo = '';
  let cuentaA = '';
  let cuentaB = '';
  let canalA = '';
  let etiquetaA = '';

  const ahora = new Date();
  const inicioDeHoy = startOfDayInZone(ZONA, ahora);
  /** Un momento de hoy ya pasado: `i` de 0 a 100 entre la medianoche de la cuenta y el arranque de la prueba. */
  const deHoy = (i: number) => new Date(inicioDeHoy.getTime() + Math.floor(((ahora.getTime() - inicioDeHoy.getTime()) * i) / 100));

  /** Lo que no puede llegarle a la IA. */
  const nombresDeClientes: string[] = [];
  const telefonos: string[] = [];
  /** Lo que las personas escribieron en `pedir`. */
  const frases: string[] = [];
  const llamadas: Llamada[] = [];
  let iaCaida = false;

  // ── Peticiones ──
  const llamar = (s: Sesion, ruta: 'pedir' | 'consultar', body: object, cuenta = s.accountId) =>
    request(app.getHttpServer()).post(`/api/redzy/${ruta}`).set('authorization', `Bearer ${s.token}`).set('x-account-id', cuenta).send(body);
  const frase = (s: Sesion, text: string, context?: ConsultaResuelta) => {
    frases.push(text);
    return llamar(s, 'pedir', { text, ...(context && { context }) });
  };
  const pedir = async (s: Sesion, text: string, context?: ConsultaResuelta) => (await frase(s, text, context).expect(200)).body as PlanRedzy;
  /** La respuesta con datos de una pregunta escrita. */
  const preguntar = async (s: Sesion, text: string, context?: ConsultaResuelta) => {
    const plan = await pedir(s, text, context);
    expect(plan.kind, `${text} → ${plan.message}`).toBe('answer');
    return plan.answer!;
  };
  const consultar = async (s: Sesion, query: ConsultaResuelta, cursor?: string) =>
    ((await llamar(s, 'consultar', { query, ...(cursor && { cursor }) }).expect(200)).body as { answer: RespuestaRedzy }).answer;
  const rechazo = async (s: Sesion, estado: number, query: ConsultaResuelta, cursor?: string) => {
    const { body } = await llamar(s, 'consultar', { query, ...(cursor && { cursor }) }).expect(estado);
    expect(body.answer).toBeUndefined();
    return body.message as string;
  };
  const cursorDe = (r: RespuestaRedzy) => {
    expect(r.list?.more?.kind).toBe('page');
    return (r.list!.more as { cursor: string }).cursor;
  };
  const claves = (r: RespuestaRedzy) => (r.list?.items ?? []).map((i) => i.key);
  const cifra = (r: RespuestaRedzy, label: string) => r.figures.find((f) => f.label === label)?.value;

  // ── Lo que hay en la base, preguntado sin pasar por los servicios que responden ──
  const enLaBase = async (desde: Date, asesorId?: string) => {
    const mensajes = await prisma.message.findMany({
      where: { accountId: cuentaA, direction: 'INBOUND', createdAt: { gte: desde, lt: new Date() }, ...(asesorId && { conversation: { assigneeId: asesorId } }) },
      select: { conversationId: true, conversation: { select: { personId: true, awaitingSince: true } } },
    });
    const personas = (filas: typeof mensajes) => new Set(filas.map((m) => m.conversation.personId)).size;
    return {
      escribieron: personas(mensajes),
      esperan: personas(mensajes.filter((m) => m.conversation.awaitingSince)),
      chats: [...new Set(mensajes.map((m) => m.conversationId))].sort(),
    };
  };
  const creadosEnLaBase = async (desde: Date, asesorId?: string) => {
    const createdAt = { gte: desde, lt: new Date() };
    return {
      chats: await prisma.conversation.count({ where: { accountId: cuentaA, createdAt, ...(asesorId && { assigneeId: asesorId }) } }),
      contactos: await prisma.person.count({ where: { accountId: cuentaA, createdAt, ...(asesorId && { ownerId: asesorId }) } }),
    };
  };
  const contactosEnLaBase = async (where: { ownerId?: string; tagId?: string } = {}) => {
    const { ownerId, tagId } = where;
    const filas = await prisma.person.findMany({ where: { accountId: cuentaA, ...(ownerId && { ownerId }), ...(tagId && { tags: { some: { tagId } } }) }, select: { id: true } });
    return filas.map((p) => p.id).sort();
  };

  // ── Datos ──
  const crearUsuario = async (clave: string, nombre: string, accountId: string, role: AccountRole, passwordHash: string) => {
    const u = await prisma.user.create({ data: { email: `${SUFIJO}-${clave}@redzilla.test`, name: nombre, passwordHash, bienvenidaVistaAt: new Date() } });
    await prisma.membership.create({ data: { accountId, userId: u.id, role } });
    return u.id;
  };

  const entrar = async (clave: string, password: string): Promise<Sesion> => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email: `${SUFIJO}-${clave}@redzilla.test`, password }).expect(200);
    return { token: res.body.accessToken as string, userId: res.body.user.id as string, accountId: res.body.user.accounts[0].id as string };
  };

  /** Un contacto con su chat, fechado como lo dejaría la recepción. */
  const crearChat = async (accountId: string, channelId: string, d: DatosDeChat) => {
    const telefono = d.telefono ?? `57300777${String(telefonos.length + 1).padStart(4, '0')}`;
    nombresDeClientes.push(d.nombre);
    telefonos.push(telefono);
    const persona = await prisma.person.create({
      data: { accountId, name: d.nombre, ownerId: d.asesor, createdAt: d.at, identifiers: { create: { accountId, type: 'PHONE', value: telefono } } },
    });
    const contestado = d.espera || d.soloNegocio ? null : new Date(d.at.getTime() + 1);
    const mensaje = (direction: 'INBOUND' | 'OUTBOUND', createdAt: Date) => ({
      accountId,
      direction,
      senderType: direction === 'INBOUND' ? ('CONTACT' as const) : ('USER' as const),
      type: 'TEXT' as const,
      body: `${PRIVADO} mensaje de ${d.nombre}`,
      status: direction === 'INBOUND' ? ('RECEIVED' as const) : ('SENT' as const),
      createdAt,
    });
    await prisma.conversation.create({
      data: {
        accountId,
        personId: persona.id,
        channelId,
        assigneeId: d.asesor,
        status: 'OPEN',
        createdAt: d.at,
        lastMessageAt: contestado ?? d.at,
        lastInboundAt: d.soloNegocio ? null : d.at,
        awaitingSince: d.espera ? d.at : null,
        summary: `${PRIVADO} resumen`,
        lastMessagePreview: `${PRIVADO} vista previa`,
        messages: {
          create: [mensaje(d.soloNegocio ? 'OUTBOUND' : 'INBOUND', d.at), ...(contestado ? [mensaje('OUTBOUND', contestado)] : [])],
        },
      },
    });
    return persona.id;
  };

  const crearCuenta = async (agencyId: string, clave: string) => {
    const cuenta = await prisma.account.create({ data: { agencyId, name: `Cuenta T14 ${clave}`, slug: `${SUFIJO}-${clave}`, internalTeam: true, timezone: ZONA } });
    await bootstrapAccountDefaults(prisma, cuenta.id);
    const canal = await prisma.channelConnection.create({
      data: { accountId: cuenta.id, type: 'WHATSAPP', name: `Canal ${clave}`, externalId: `${SUFIJO}-${clave}` },
    });
    return { id: cuenta.id, canalId: canal.id };
  };

  /** Borra solo lo de las cuentas, usuarios y planes que llevan la marca. Con una lista vacía no borra nada. */
  const borrarLoMarcado = async () => {
    const soloIds = (filas: { id: string }[]) => filas.map((f) => f.id);
    const agencias = soloIds(await prisma.agency.findMany({ where: { slug: { startsWith: PREFIJO } }, select: { id: true } }));
    const cuentas = soloIds(await prisma.account.findMany({ where: { agencyId: { in: agencias } }, select: { id: true } }));
    const usuarios = soloIds(await prisma.user.findMany({ where: { email: { startsWith: PREFIJO } }, select: { id: true } }));
    const suyo = { where: { accountId: { in: cuentas } } };
    await prisma.message.deleteMany(suyo);
    await prisma.conversation.deleteMany(suyo);
    await prisma.person.deleteMany(suyo);
    await prisma.channelConnection.deleteMany(suyo);
    await prisma.tag.deleteMany(suyo);
    await prisma.pipeline.deleteMany(suyo);
    await prisma.lostReason.deleteMany(suyo);
    await prisma.quickReply.deleteMany(suyo);
    await prisma.messageTemplate.deleteMany(suyo);
    await prisma.aiProviderStep.deleteMany(suyo);
    await prisma.aiUsage.deleteMany(suyo);
    await prisma.aiAgentConfig.deleteMany(suyo);
    await prisma.auditLog.deleteMany({ where: { OR: [{ accountId: { in: cuentas } }, { actorId: { in: usuarios } }] } });
    await prisma.membership.deleteMany(suyo);
    await prisma.account.deleteMany({ where: { id: { in: cuentas } } });
    await prisma.user.deleteMany({ where: { id: { in: usuarios } } });
    await prisma.agency.deleteMany({ where: { id: { in: agencias } } });
    await prisma.planAiCap.deleteMany({ where: { plan: { startsWith: PREFIJO } } });
  };

  const restos = async () => {
    const suyo = { where: { accountId: { in: [cuentaA, cuentaB].filter(Boolean) } } };
    return {
      agencias: await prisma.agency.count({ where: { slug: { startsWith: PREFIJO } } }),
      cuentas: await prisma.account.count({ where: { slug: { startsWith: PREFIJO } } }),
      usuarios: await prisma.user.count({ where: { email: { startsWith: PREFIJO } } }),
      planes: await prisma.planAiCap.count({ where: { plan: { startsWith: PREFIJO } } }),
      contactos: await prisma.person.count(suyo),
      chats: await prisma.conversation.count(suyo),
      mensajes: await prisma.message.count(suyo),
      canales: await prisma.channelConnection.count(suyo),
      consumoDeIa: await prisma.aiUsage.count(suyo),
      demas:
        (await prisma.tag.count(suyo)) +
        (await prisma.pipeline.count(suyo)) +
        (await prisma.stage.count(suyo)) +
        (await prisma.lostReason.count(suyo)) +
        (await prisma.quickReply.count(suyo)) +
        (await prisma.messageTemplate.count(suyo)) +
        (await prisma.aiAgentConfig.count(suyo)) +
        (await prisma.aiProviderStep.count(suyo)) +
        (await prisma.membership.count(suyo)) +
        (await prisma.auditLog.count(suyo)),
    };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = app.get(PrismaService);

    for (const proveedor of app.get<AiProvider[]>(AI_PROVIDERS)) {
      const deVerdad = proveedor.call.bind(proveedor);
      vi.spyOn(proveedor, 'call').mockImplementation(async (entrada) => {
        llamadas.push({ proveedor: proveedor.name, system: entrada.system, messages: structuredClone(entrada.messages) });
        if (proveedor.name !== 'mock' || iaCaida) throw new AiProviderError('cortado por la prueba', proveedor.name);
        return deVerdad(entrada);
      });
      if (proveedor.hasPlatformKey) vi.spyOn(proveedor, 'hasPlatformKey').mockReturnValue(false);
    }

    await borrarLoMarcado();
    const password = `T14-${randomUUID()}`;
    const hash = await app.get(PasswordService).hash(password);
    const agencia = await prisma.agency.create({ data: { name: 'Agencia T14', slug: SUFIJO } });
    const a = await crearCuenta(agencia.id, 'a');
    const b = await crearCuenta(agencia.id, 'b');
    cuentaA = a.id;
    cuentaB = b.id;
    canalA = a.canalId;

    await crearUsuario('duena', 'Olga Propietaria', cuentaA, 'OWNER', hash);
    await crearUsuario('gerente', 'Marta Gerente', cuentaA, 'MANAGER', hash);
    const camiloRojas = await crearUsuario('asesor', 'Camilo Rojas', cuentaA, 'ADVISOR', hash);
    camiloPardo = await crearUsuario('asesor2', 'Camilo Pardo', cuentaA, 'ADVISOR', hash);
    await crearUsuario('observador', 'Vera Observadora', cuentaA, 'VIEWER', hash);
    await crearUsuario('otra', 'Paula Ajena', cuentaB, 'OWNER', hash);
    duena = await entrar('duena', password);
    gerente = await entrar('gerente', password);
    asesor = await entrar('asesor', password);
    observador = await entrar('observador', password);
    otra = await entrar('otra', password);

    // Hoy: 13 personas escriben (8 de Rojas, 4 de Pardo y 1 sin asignar) y 6 esperan respuesta (3, 2 y 1).
    const personas: Record<string, string> = {};
    const deRojas = ['Eustaquio Berrocal', 'Filomena Arrieta', 'Casilda Urrego', 'Bonifacio Lemus', 'Domitila Carvajal', 'Evaristo Mancera', 'Genoveva Patiño', 'Leovigildo Sarmiento'];
    const dePardo = [ZORAIDA, 'Nicanora Velandia', 'Obdulio Cifuentes', 'Petronila Buitrago'];
    for (const [i, nombre] of deRojas.entries()) {
      personas[nombre] = await crearChat(cuentaA, canalA, { nombre, asesor: camiloRojas, at: deHoy(10 + i * 5), espera: i < 3 });
    }
    for (const [i, nombre] of dePardo.entries()) {
      personas[nombre] = await crearChat(cuentaA, canalA, {
        nombre,
        asesor: camiloPardo,
        at: deHoy(52 + i * 5),
        espera: i === 1 || i === 2,
        ...(nombre === ZORAIDA && { telefono: '573115550142' }),
      });
    }
    await crearChat(cuentaA, canalA, { nombre: 'Quiterio Galindo', asesor: null, at: deHoy(75), espera: true });
    // Fuera de «te escribieron» de hoy.
    await crearChat(cuentaA, canalA, { nombre: 'Remigia Olarte', asesor: camiloRojas, at: deHoy(80), soloNegocio: true });
    await crearChat(cuentaA, canalA, { nombre: 'Saturnino Monroy', asesor: camiloRojas, at: new Date(inicioDeHoy.getTime() - 6 * HORA) });
    await crearChat(cuentaA, canalA, { nombre: 'Tiburcia Forero', asesor: camiloPardo, at: new Date(inicioDeHoy.getTime() - 3 * DIA + 12 * HORA), espera: true });
    await crearChat(cuentaA, canalA, { nombre: 'Venancio Triana', asesor: camiloRojas, at: new Date(inicioDeHoy.getTime() - 10 * DIA) });

    etiquetaA = (await prisma.tag.findFirstOrThrow({ where: { accountId: cuentaA, name: 'Interesado' } })).id;
    for (const nombre of [ZORAIDA, 'Filomena Arrieta', 'Nicanora Velandia']) {
      await prisma.personTag.create({ data: { accountId: cuentaA, personId: personas[nombre], tagId: etiquetaA } });
    }

    // La otra cuenta tiene lo suyo: un chat de hoy sin responder.
    await crearChat(cuentaB, b.canalId, { nombre: 'Ubaldina Cienfuegos', asesor: null, at: deHoy(60), espera: true });
  }, 120_000);

  afterAll(async () => {
    await borrarLoMarcado();
    const quedan = await restos();
    vi.restoreAllMocks();
    await app.close();
    expect(quedan).toEqual({ agencias: 0, cuentas: 0, usuarios: 0, planes: 0, contactos: 0, chats: 0, mensajes: 0, canales: 0, consumoDeIa: 0, demas: 0 });
  }, 60_000);

  /** Ni nombres, ni teléfonos, ni textos de los clientes en lo que la plataforma le manda a la IA. */
  const sinClientes = (system: string) => {
    const texto = system.toLowerCase();
    const prohibidos = [PRIVADO, ...nombresDeClientes.flatMap((n) => n.split(' ')), ...telefonos.map((t) => t.slice(2))];
    // Un teléfono también se escapa escrito con espacios, guiones o paréntesis.
    const sinSeparadores = texto.replace(/[ ()+.-]/g, '');
    expect(prohibidos.filter((p) => texto.includes(p.toLowerCase()) || sinSeparadores.includes(p.toLowerCase()))).toEqual([]);
  };
  const lineaAnterior = (system: string) => /^Consulta anterior: (.*)$/m.exec(system)?.[1];

  describe('preguntar con una frase y seguir preguntando', () => {
    let deHoyPedido: RespuestaRedzy;

    it('«las conversaciones de hoy»: las cifras son las de la base y los que esperan van primero', async () => {
      const base = await enLaBase(inicioDeHoy);
      expect([base.escribieron, base.esperan, base.chats.length]).toEqual([13, 6, 13]);

      deHoyPedido = await preguntar(duena, 'las conversaciones de hoy');
      expect(deHoyPedido.query).toEqual({ type: 'CONVERSATIONS', period: { kind: 'TODAY' } });
      expect(deHoyPedido.sentence).toBe(`Hoy te escribieron ${base.escribieron} personas y ${base.esperan} siguen sin respuesta.`);
      expect(deHoyPedido.periodLabel).toMatch(/^hoy, /);
      expect(deHoyPedido.note).toBe('Aparte, a 1 le escribió el negocio y no ha escrito en este periodo.');
      expect(deHoyPedido.figures).toEqual([
        { label: 'Te escribieron', value: base.escribieron },
        { label: 'Siguen sin respuesta', value: base.esperan, tone: 'alert' },
        { label: 'Ya respondidas', value: base.escribieron - base.esperan },
      ]);
      expect(deHoyPedido.list?.total).toBe(base.chats.length);
      expect(deHoyPedido.list?.items).toHaveLength(10);

      const queEsperan = await prisma.conversation.findMany({
        where: { id: { in: base.chats }, awaitingSince: { not: null } },
        orderBy: { awaitingSince: 'asc' },
        select: { id: true, person: { select: { name: true } } },
      });
      const items = deHoyPedido.list!.items;
      expect(items.slice(0, 6).map((i) => [i.key, i.title, i.href])).toEqual(queEsperan.map((c) => [c.id, c.person.name, `/bandeja/${c.id}`]));
      expect(items.slice(0, 6).every((i) => i.detail?.startsWith('Espera hace '))).toBe(true);
      expect(items.slice(6).map((i) => i.detail)).toEqual(['respondida', 'respondida', 'respondida', 'respondida']);
    });

    it('«Ver más» sigue con los que faltan, sin repetir ni saltar ninguno (A30)', async () => {
      const base = await enLaBase(inicioDeHoy);
      const segunda = await consultar(duena, deHoyPedido.query, cursorDe(deHoyPedido));
      expect(segunda.list?.total).toBe(13);
      expect(segunda.list?.items).toHaveLength(3);
      expect(segunda.list?.more).toBeUndefined();
      expect(segunda.figures).toEqual(deHoyPedido.figures);
      expect([...claves(deHoyPedido), ...claves(segunda)].sort()).toEqual(base.chats);
    });

    it('«¿y en 7 días?» con la consulta anterior: mismo tema, otro periodo y cifras de la base (A27)', async () => {
      const base = await enLaBase(new Date(Date.now() - 7 * DIA));
      expect([base.escribieron, base.esperan]).toEqual([15, 7]);
      // La respuesta anterior trae nombres de clientes: son lo que no debe volver hacia la IA.
      expect(deHoyPedido.list!.items.every((i) => nombresDeClientes.includes(i.title))).toBe(true);

      const semana = await preguntar(duena, '¿y en 7 días?', deHoyPedido.query);
      expect(semana.query).toEqual({ type: 'CONVERSATIONS', period: { kind: 'LAST_N_DAYS', days: 7 } });
      expect(semana.sentence).toBe(`En los últimos 7 días te escribieron ${base.escribieron} personas y ${base.esperan} siguen sin respuesta.`);
      expect([cifra(semana, 'Te escribieron'), cifra(semana, 'Siguen sin respuesta'), semana.list?.total]).toEqual([base.escribieron, base.esperan, base.chats.length]);

      const { system } = llamadas.at(-1)!;
      expect(JSON.parse(lineaAnterior(system)!)).toEqual({ type: 'CONVERSATIONS', period: { kind: 'TODAY' } });
      sinClientes(system);
    });
  });

  describe('buscar un contacto (A20)', () => {
    let porTelefono: RespuestaRedzy;
    const esZoraida = async (r: RespuestaRedzy) => {
      const { id } = await prisma.person.findFirstOrThrow({ where: { accountId: cuentaA, name: ZORAIDA }, select: { id: true } });
      expect(r.list?.total).toBe(1);
      expect(r.list?.items).toEqual([{ key: id, kind: 'contact', title: ZORAIDA, href: `/contactos/${id}` }]);
    };

    it('por nombre', async () => {
      const r = await preguntar(duena, `Busca a ${ZORAIDA}`);
      expect(r.query).toEqual({ type: 'CONTACTS', search: ZORAIDA });
      expect(r.sentence).toBe(`Encontré 1 con «${ZORAIDA}».`);
      await esZoraida(r);
    });

    it('por teléfono', async () => {
      porTelefono = await preguntar(duena, `busca el contacto con el teléfono ${TELEFONO_DE_ZORAIDA}`);
      expect(porTelefono.query).toEqual({ type: 'CONTACTS', search: TELEFONO_DE_ZORAIDA });
      expect(porTelefono.sentence).toBe(`Encontré 1 con «${TELEFONO_DE_ZORAIDA}».`);
      await esZoraida(porTelefono);
    });

    it('la pregunta siguiente no le repite a la IA lo que se buscó (A27)', async () => {
      const r = await preguntar(duena, '¿y con la etiqueta Interesado?', porTelefono.query);
      const conEtiqueta = await contactosEnLaBase({ tagId: etiquetaA });
      expect(r.query).toEqual({ type: 'CONTACTS', tagId: etiquetaA });
      expect(r.sentence).toBe(`Tienes ${conEtiqueta.length} contactos con la etiqueta «Interesado».`);
      expect(claves(r).sort()).toEqual(conEtiqueta);

      const { system } = llamadas.at(-1)!;
      expect(JSON.parse(lineaAnterior(system)!)).toEqual({ type: 'CONTACTS' });
      sinClientes(system);
    });

    it('«Ver más» de Contactos recorre todos, sin repetir ni saltar (A30)', async () => {
      const todos = await contactosEnLaBase();
      expect(todos).toHaveLength(17);
      const primera = await consultar(duena, { type: 'CONTACTS' });
      expect([primera.sentence, primera.list?.total, primera.list?.items.length]).toEqual(['Tienes 17 contactos.', 17, 10]);
      const segunda = await consultar(duena, primera.query, cursorDe(primera));
      // El total solo se cuenta en la primera página: en la segunda viaja en el cursor.
      expect([segunda.list?.total, segunda.list?.items.length, segunda.list?.more]).toEqual([17, 7, undefined]);
      expect([...claves(primera), ...claves(segunda)].sort()).toEqual(todos);
    });

    it('el cursor de una lista no sirve para otra consulta', async () => {
      const chats = await consultar(duena, { type: 'CONVERSATIONS', period: { kind: 'TODAY' } });
      expect(await rechazo(duena, 400, { type: 'CONTACTS' }, cursorDe(chats))).toBe(NO_SE_PUDO);
      expect(await rechazo(duena, 400, { type: 'CONVERSATIONS', period: { kind: 'LAST_N_DAYS', days: 7 } }, cursorDe(chats))).toBe(NO_SE_PUDO);
    });
  });

  describe('dos asesores con el mismo nombre (A22)', () => {
    it('pregunta cuál, y tocar una opción responde lo de esa persona', async () => {
      const plan = await pedir(duena, 'las conversaciones de Camilo');
      expect([plan.kind, plan.message, plan.needsClarification]).toEqual(['clarify', '¿A cuál «Camilo» te refieres?', true]);
      expect(plan.answer).toBeUndefined();
      const consulta = (assigneeId: string) => ({ type: 'CONVERSATIONS', period: { kind: 'TODAY' }, assigneeId });
      expect(plan.options).toEqual([
        { label: 'Camilo Rojas', query: consulta(asesor.userId) },
        { label: 'Camilo Pardo', query: consulta(camiloPardo) },
      ]);

      for (const [i, id, escribieron, esperan] of [
        [0, asesor.userId, 8, 3],
        [1, camiloPardo, 4, 2],
      ] as const) {
        const { label, query } = plan.options![i];
        const base = await enLaBase(inicioDeHoy, id);
        expect([base.escribieron, base.esperan]).toEqual([escribieron, esperan]);
        const r = await consultar(duena, query);
        expect(r.sentence).toBe(`Hoy a ${label} le escribieron ${escribieron} personas y ${esperan} siguen sin respuesta.`);
        expect([cifra(r, 'Te escribieron'), cifra(r, 'Siguen sin respuesta')]).toEqual([escribieron, esperan]);
        expect(claves(r).sort()).toEqual(base.chats);
      }
    });
  });

  describe('el asesor solo ve lo suyo (A5) y no puede pedir lo de otro (A6)', () => {
    it('sus conversaciones de hoy, sin la nota de a quién le escribió el negocio', async () => {
      const base = await enLaBase(inicioDeHoy, asesor.userId);
      expect([base.escribieron, base.esperan]).toEqual([8, 3]);
      const r = await preguntar(asesor, 'las conversaciones de hoy');
      expect(r.sentence).toBe('Hoy te escribieron 8 personas y 3 siguen sin respuesta.');
      expect(r.note).toBeUndefined();
      expect([r.list?.total, r.list?.more]).toEqual([8, undefined]);
      expect(claves(r).sort()).toEqual(base.chats);
    });

    it('su informe de hoy cuenta solo sus chats y sus contactos', async () => {
      const suyo = await creadosEnLaBase(inicioDeHoy, asesor.userId);
      expect(suyo).toEqual({ chats: 9, contactos: 9 });
      expect(await creadosEnLaBase(inicioDeHoy)).toEqual({ chats: 14, contactos: 14 });
      const r = await preguntar(asesor, 'el informe de hoy');
      expect([cifra(r, 'Chats atendidos'), cifra(r, 'Contactos nuevos')]).toEqual([suyo.chats, suyo.contactos]);
    });

    it('sus contactos: ni en la lista ni buscando aparecen los de otro', async () => {
      const suyos = await contactosEnLaBase({ ownerId: asesor.userId });
      expect(suyos).toHaveLength(11);
      const primera = await consultar(asesor, { type: 'CONTACTS' });
      const segunda = await consultar(asesor, primera.query, cursorDe(primera));
      expect([primera.list?.total, segunda.list?.total]).toEqual([11, 11]);
      expect([...claves(primera), ...claves(segunda)].sort()).toEqual(suyos);

      const zoraida = await consultar(asesor, { type: 'CONTACTS', search: ZORAIDA });
      expect([zoraida.sentence, zoraida.list]).toEqual([`No encontré contactos con «${ZORAIDA}».`, undefined]);
    });

    it('en las cifras del equipo solo sale él', async () => {
      const r = await consultar(asesor, { type: 'TEAM' });
      expect(claves(r)).toEqual([asesor.userId]);
      expect(r.sentence).toBe('Hoy tuviste 9 conversaciones.');
    });

    it('pedir las de otro asesor, por frase o por consulta, se niega sin cifras', async () => {
      const plan = await pedir(asesor, 'las conversaciones de Camilo Pardo');
      expect(plan).toEqual({ kind: 'denied', message: SIN_PERMISO, needsClarification: false, items: [] });

      expect(await rechazo(asesor, 403, { type: 'CONVERSATIONS', period: { kind: 'TODAY' }, assigneeId: camiloPardo })).toBe(SIN_PERMISO);
      expect(await rechazo(asesor, 403, { type: 'TEAM', assigneeId: camiloPardo })).toBe(SIN_PERMISO);
      expect(await rechazo(asesor, 403, { type: 'CONVERSATIONS', state: 'UNASSIGNED' })).toBe(SIN_PERMISO);
    });
  });

  describe('lo que el rol no permite (A15, A17)', () => {
    const NEGADA = { kind: 'denied', message: SIN_PERMISO, needsClarification: false, items: [] };

    it('qué hizo el equipo: ni el asesor ni el gerente; la dueña sí', async () => {
      expect(await pedir(asesor, 'qué hizo el equipo hoy')).toEqual(NEGADA);
      expect(await pedir(gerente, 'qué hizo el equipo hoy')).toEqual(NEGADA);
      for (const quien of [asesor, gerente]) expect(await rechazo(quien, 403, { type: 'TEAM_ACTIVITY' })).toBe(SIN_PERMISO);
      expect((await consultar(duena, { type: 'TEAM_ACTIVITY' })).query.type).toBe('TEAM_ACTIVITY');
    });

    it('qué hicieron la IA o Redzy: el asesor no; el gerente sí', async () => {
      expect(await pedir(asesor, 'qué hicieron la IA o Redzy')).toEqual(NEGADA);
      expect(await rechazo(asesor, 403, { type: 'AI_ACTIVITY' })).toBe(SIN_PERMISO);
      expect((await consultar(gerente, { type: 'AI_ACTIVITY' })).figures.map((f) => f.label)).toEqual(['Resueltos por la IA', 'Pasados a un asesor', 'Tareas de Redzy']);
    });

    it('el observador no usa Redzy, ni preguntando ni consultando, y nada llega a la IA', async () => {
      const antes = llamadas.length;
      // Esta no cuenta como frase enviada a la IA: se manda sin anotarla.
      const { body } = await llamar(observador, 'pedir', { text: 'las conversaciones de hoy' }).expect(403);
      expect(body.answer).toBeUndefined();
      expect(await rechazo(observador, 403, { type: 'CONVERSATIONS', period: { kind: 'TODAY' } })).toBe(SIN_PERMISO);
      expect(llamadas).toHaveLength(antes);
    });
  });

  describe('otra cuenta (A7)', () => {
    it('preguntando lo mismo solo ve lo suyo', async () => {
      const r = await preguntar(otra, 'las conversaciones de hoy');
      expect(r.sentence).toBe('Hoy te escribió 1 persona y 1 sigue sin respuesta.');
      expect(r.note).toBeUndefined();
      expect(r.list?.items.map((i) => i.title)).toEqual(['Ubaldina Cienfuegos']);
    });

    it('tampoco en lo pendiente, el informe ni los cambios del equipo se cuela nada de la primera', async () => {
      expect((await consultar(otra, { type: 'CONVERSATIONS', state: 'UNANSWERED' })).list?.items.map((i) => i.title)).toEqual(['Ubaldina Cienfuegos']);
      const informe = await consultar(otra, { type: 'REPORT' });
      expect([cifra(informe, 'Chats atendidos'), cifra(informe, 'Contactos nuevos')]).toEqual([1, 1]);
      // Un cambio anotado en la primera cuenta: la segunda no lo ve y la primera sí (si no, no probaría nada).
      const fila = await prisma.auditLog.create({ data: { accountId: cuentaA, actorId: duena.userId, actorKind: 'USER', action: 'tag.created', entity: 'Tag', entityId: 'redzy-t14-cambio' } });
      try {
        expect((await consultar(duena, { type: 'TEAM_ACTIVITY' })).list?.items.length).toBeGreaterThan(0);
        const deOtra = await consultar(otra, { type: 'TEAM_ACTIVITY' });
        expect([deOtra.sentence, deOtra.list]).toEqual(['Hoy no hubo cambios.', undefined]);
      } finally {
        await prisma.auditLog.delete({ where: { id: fila.id } });
      }
    });

    it('no encuentra los contactos de la primera, por nombre ni por teléfono', async () => {
      const r = await preguntar(otra, `Busca a ${ZORAIDA}`);
      expect([r.sentence, r.list]).toEqual([`No encontré contactos con «${ZORAIDA}».`, undefined]);
      expect((await consultar(otra, { type: 'CONTACTS', search: TELEFONO_DE_ZORAIDA })).list).toBeUndefined();
      expect((await consultar(otra, { type: 'CONTACTS' })).list?.items.map((i) => i.title)).toEqual(['Ubaldina Cienfuegos']);
    });

    it('no puede usar los ids ni los cursores de la primera, ni entrar con su número de cuenta', async () => {
      const periodo = { kind: 'TODAY' } as const;
      for (const ajeno of [{ assigneeId: camiloPardo }, { tagId: etiquetaA }, { channelIds: [canalA] }]) {
        expect(await rechazo(otra, 404, { type: 'CONVERSATIONS', period: periodo, ...ajeno })).toBe(NO_SE_PUDO);
      }
      for (const query of [{ type: 'CONVERSATIONS', period: periodo }, { type: 'CONTACTS' }] satisfies ConsultaResuelta[]) {
        const deLaPrimera = await consultar(duena, query);
        expect(await rechazo(otra, 400, query, cursorDe(deLaPrimera))).toBe(NO_SE_PUDO);
      }
      const { body } = await llamar(otra, 'consultar', { query: { type: 'CONTACTS' } }, cuentaA).expect(403);
      expect(body.answer).toBeUndefined();
    });

    it('una consulta anterior con ids de la primera no le llega a la IA', async () => {
      const plan = await pedir(otra, '¿y ayer?', { type: 'CONVERSATIONS', assigneeId: camiloPardo });
      expect(plan.answer).toBeUndefined();
      const { system } = llamadas.at(-1)!;
      expect(lineaAnterior(system)).toBeUndefined();
      expect(system).not.toContain('Camilo');
      sinClientes(system);
    });
  });

  describe('sin IA disponible (A26)', () => {
    const sinCifras = (body: Record<string, unknown>) => expect([body.answer, body.items, body.options]).toEqual([undefined, undefined, undefined]);

    it('con la IA caída: el aviso de siempre y ninguna cifra', async () => {
      iaCaida = true;
      try {
        const { body } = await frase(otra, 'las conversaciones de hoy').expect(503);
        expect(body.message).toBe('Redzy no está disponible');
        sinCifras(body);
      } finally {
        iaCaida = false;
      }
    });

    it('con el tope del día agotado: el aviso de siempre, ninguna cifra y sin llamar a la IA', async () => {
      const plan = `${SUFIJO}-sin-tope`;
      await prisma.planAiCap.create({ data: { plan, dailyCap: 0 } });
      await prisma.account.update({ where: { id: cuentaB }, data: { plan } });
      // Un paso con la llave de la plataforma es el que gasta tope; con el tope en cero ni se intenta.
      await prisma.aiProviderStep.create({ data: { accountId: cuentaB, role: 'ATENCION', position: 0, provider: 'gemini', model: 'modelo-t14' } });
      const antes = llamadas.length;
      const { body } = await frase(otra, 'las conversaciones de hoy').expect(503);
      expect(body.message).toBe('No se pudo atender la tarea: Redzy agotó su tope de hoy. Conecta tu propia IA o vuelve mañana.');
      sinCifras(body);
      expect(llamadas).toHaveLength(antes);
    });
  });

  // Va al final: revisa todo lo que las pruebas de arriba le mandaron a la IA.
  describe('lo que se le mandó a la IA (A27)', () => {
    it('solo la frase de la persona y unas indicaciones sin nada de los clientes', () => {
      expect(nombresDeClientes).toHaveLength(18);
      expect(llamadas.length).toBeGreaterThanOrEqual(15);
      for (const { system, messages } of llamadas) {
        expect(system).toContain('REDZY_ASISTENTE');
        expect(messages).toEqual([{ role: 'user', content: expect.any(String) }]);
        expect(frases).toContain(messages[0].content);
        sinClientes(system);
      }
      // Ningún proveedor real recibió nada.
      expect([...new Set(llamadas.map((l) => l.proveedor))]).toEqual(['mock']);
    });
  });
});
