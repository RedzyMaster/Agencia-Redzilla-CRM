/** Equipos de asesores: quién puede tocarlos, qué filtran y cómo reparten, contra la base de pruebas. */
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { JwtService } from '@nestjs/jwt';
import { env } from '../src/config/env.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { RoutingService } from '../src/modules/routing/routing.service.js';
import { InboxService } from '../src/modules/inbox/inbox.service.js';
import { REGLAS_POR_DEFECTO, type ReglasDeReparto } from '../src/modules/routing/reglas-de-reparto.js';
import type { AccountRole } from '../src/generated/prisma/client.js';

describe('Equipos (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let routing: RoutingService;
  const cuentas: string[] = [];
  const usuarios: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    prisma = app.get(PrismaService);
    routing = app.get(RoutingService);
  });

  afterAll(async () => {
    await prisma.account.deleteMany({ where: { id: { in: cuentas } } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: { in: usuarios } } }).catch(() => undefined);
    await app.close();
  });

  async function cuenta(miembros: Record<string, AccountRole>) {
    const marca = randomUUID().slice(0, 8);
    const agency = await prisma.agency.findFirstOrThrow({ select: { id: true } });
    const account = await prisma.account.create({ data: { agencyId: agency.id, name: `Equipos ${marca}`, slug: `equipos-${marca}`, plan: 'Profesional' } });
    cuentas.push(account.id);
    const ids: Record<string, string> = {};
    for (const [nombre, rol] of Object.entries(miembros)) {
      const user = await prisma.user.create({ data: { email: `${nombre.toLowerCase()}-${marca}@equipos.test`, name: nombre, passwordHash: 'x' } });
      usuarios.push(user.id);
      ids[nombre] = user.id;
      await prisma.membership.create({ data: { accountId: account.id, userId: user.id, role: rol, presence: 'ONLINE' } });
    }
    const canal = async (nombre: string) =>
      (await prisma.channelConnection.create({ data: { accountId: account.id, type: 'WHATSAPP', name: nombre, externalId: `eq-${marca}-${nombre}`, displayIdentifier: '+57 300 000 0000' } })).id;
    const principal = await canal('principal');
    let n = 0;
    const chat = async (datos: { assigneeId?: string; teamId?: string; channelId?: string; awaitingSince?: Date } = {}) => {
      const person = await prisma.person.create({ data: { accountId: account.id, name: `Cliente ${++n}`, ownerId: datos.assigneeId } });
      const c = await prisma.conversation.create({ data: { accountId: account.id, personId: person.id, channelId: principal, status: 'OPEN', aiState: 'HANDED_OFF', ...datos } });
      return { id: c.id, personId: person.id };
    };
    const como = async (nombre: string) => {
      // Se firma aquí: entrar de verdad con cada persona choca con el límite de ingresos por minuto.
      const token = await app.get(JwtService).signAsync({ sub: ids[nombre], aud: 'cliente' }, { secret: env().JWT_ACCESS_SECRET, expiresIn: 600 });
      return (m: 'get' | 'post' | 'patch' | 'put' | 'delete', ruta: string) => request(app.getHttpServer())[m](ruta).set('authorization', `Bearer ${token}`).set('x-account-id', account.id);
    };
    return { accountId: account.id, ids, canal, chat, como };
  }

  const GENTE: Record<string, AccountRole> = { Olga: 'OWNER', Ana: 'ADVISOR', Beto: 'ADVISOR', Caro: 'ADVISOR', Gina: 'MANAGER', Vera: 'VIEWER' };
  const delChat = (id: string) => prisma.conversation.findUniqueOrThrow({ where: { id }, select: { assigneeId: true, teamId: true } });
  const notas = async (id: string) => (await prisma.message.findMany({ where: { conversationId: id, type: 'NOTE' } })).map((m) => m.body ?? '');
  const reglas = (r: Partial<ReglasDeReparto> = {}) => ({ ...REGLAS_POR_DEFECTO, ...r });
  const entregar = async (accountId: string, id: string) => {
    await routing.handoff(accountId, id, { reason: 'Quiere hablar con alguien' });
    return delChat(id);
  };

  it('solo propietario y administrador los crean, cambian y borran; un canal es de un solo equipo y el nombre no se repite', async () => {
    const c = await cuenta(GENTE);
    const [olga, gina, ana] = [await c.como('Olga'), await c.como('Gina'), await c.como('Ana')];
    const canal = await c.canal('ventas');
    const ventas = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Ana], channelIds: [canal] }).expect(201)).body.id as string;
    await gina('post', '/teams').send({ name: 'Otro' }).expect(403);
    await ana('patch', `/teams/${ventas}`).send({ name: 'Otro' }).expect(403);
    await ana('delete', `/teams/${ventas}`).expect(403);
    await gina('put', `/teams/${ventas}/rules`).send({ reglas: null }).expect(403);
    await gina('get', '/teams/stats').expect(200);
    await ana('get', '/teams/stats').expect(403);
    await olga('post', '/teams').send({ name: 'Ventas' }).expect(409);
    await olga('post', '/teams').send({ name: 'Con observador', userIds: [c.ids.Vera] }).expect(400);
    await olga('post', '/teams').send({ name: 'Soporte', channelIds: [canal] }).expect(201);
    const lista = (await ana('get', '/teams').expect(200)).body as { name: string; userIds: string[]; channelIds: string[] }[];
    expect(lista.map((e) => [e.name, e.userIds, e.channelIds])).toEqual([
      ['Ventas', [c.ids.Ana], []],
      ['Soporte', [], [canal]],
    ]);
  });

  it('otra cuenta no los ve, no los cambia ni mete en ellos a su gente o sus chats', async () => {
    const mia = await cuenta(GENTE);
    const ajena = await cuenta({ Zoe: 'OWNER', Yan: 'ADVISOR' });
    const olga = await mia.como('Olga');
    const zoe = await ajena.como('Zoe');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [mia.ids.Ana] }).expect(201)).body.id as string;
    expect((await zoe('get', '/teams').expect(200)).body).toEqual([]);
    expect((await zoe('get', '/teams/stats').expect(200)).body).toEqual([]);
    await zoe('patch', `/teams/${equipo}`).send({ name: 'Mío' }).expect(404);
    await zoe('put', `/teams/${equipo}/rules`).send({ reglas: null }).expect(404);
    await zoe('delete', `/teams/${equipo}`).expect(404);
    await zoe('post', '/teams').send({ name: 'Robo', userIds: [mia.ids.Ana] }).expect(400);
    const suyo = await ajena.chat({ assigneeId: ajena.ids.Yan });
    await zoe('patch', `/conversations/${suyo.id}/team`).send({ teamId: equipo }).expect(404);
    await zoe('put', '/routing/rules').send(reglas({ siNadie: equipo })).expect(404);
    const mio = await mia.chat();
    await zoe('patch', `/conversations/${mio.id}/team`).send({ teamId: null }).expect(404);
    expect((await zoe('get', `/conversations?teamId=${equipo}`).expect(200)).body.items).toEqual([]);
    expect((await zoe('get', `/contacts?teamIds=${equipo}`).expect(200)).body.items).toEqual([]);
  });

  it('filtra bandeja, contactos y acciones masivas; un asesor no ve de más y borrar el equipo no borra nada', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Ana] }).expect(201)).body.id as string;
    const porPersona = await c.chat({ assigneeId: c.ids.Ana, awaitingSince: new Date() });
    const porEquipo = await c.chat({ teamId: equipo });
    const fuera = await c.chat({ assigneeId: c.ids.Beto });
    const ids = async (quien: Awaited<ReturnType<typeof c.como>>, ruta: string) => ((await quien('get', ruta).expect(200)).body.items as { id: string }[]).map((i) => i.id).sort();

    expect(await ids(olga, `/conversations?teamId=${equipo}`)).toEqual([porPersona.id, porEquipo.id].sort());
    expect(await ids(olga, `/contacts?teamIds=${equipo}`)).toEqual([porPersona.personId, porEquipo.personId].sort());
    // Un equipo que ya no existe no abre la lista: no trae a nadie.
    expect(await ids(olga, '/contacts?teamIds=no-existe')).toEqual([]);
    const beto = await c.como('Beto');
    expect(await ids(beto, `/conversations?teamId=${equipo}`)).toEqual([]);
    expect(await ids(beto, `/contacts?teamIds=${equipo}`)).toEqual([]);
    expect((await olga('get', '/teams/stats').expect(200)).body).toEqual([{ teamId: equipo, clientes: 2, abiertos: 2, sinResponder: 1 }]);

    const tag = await prisma.tag.create({ data: { accountId: c.accountId, name: 'Del equipo', color: '#000000' } });
    await olga('post', '/contacts/bulk').send({ filter: { teamIds: [equipo] }, action: { type: 'addTag', tagId: tag.id } }).expect((r) => expect(r.status, JSON.stringify(r.body)).toBeLessThan(300));
    const etiquetados = (await prisma.personTag.findMany({ where: { tagId: tag.id } })).map((t) => t.personId).sort();
    expect(etiquetados).toEqual([porPersona.personId, porEquipo.personId].sort());

    await olga('delete', `/teams/${equipo}`).expect(204);
    expect(await delChat(porEquipo.id)).toEqual({ assigneeId: null, teamId: null });
    expect(await prisma.conversation.count({ where: { id: { in: [porPersona.id, porEquipo.id, fuera.id] } } })).toBe(3);
  });

  it('el chat del canal de un equipo queda en él y se reparte solo entre su gente, con su turno', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const canal = await c.canal('ventas');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Beto, c.ids.Caro], channelIds: [canal] }).expect(201)).body.id as string;
    await olga('put', `/teams/${equipo}/rules`).send({ reglas: reglas({ modo: 'turnos' }) }).expect(200);
    // Uno del negocio entre medias no le mueve el turno al equipo.
    const primero = await entregar(c.accountId, (await c.chat({ channelId: canal })).id);
    await entregar(c.accountId, (await c.chat()).id);
    const segundo = await entregar(c.accountId, (await c.chat({ channelId: canal })).id);
    expect([primero.teamId, segundo.teamId]).toEqual([equipo, equipo]);
    expect(new Set([primero.assigneeId, segundo.assigneeId])).toEqual(new Set([c.ids.Beto, c.ids.Caro]));
  });

  it('las reglas propias vuelven tal como se guardaron (la pantalla compara para saber si hay cambios)', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas' }).expect(201)).body.id as string;
    const enviadas = reglas({ modo: 'turnos', horario: { dias: [1], desde: '08:00', hasta: '18:00' } });
    await olga('put', `/teams/${equipo}/rules`).send({ reglas: enviadas }).expect(200);
    const [leido] = (await olga('get', '/teams').expect(200)).body as { routingRules: unknown }[];
    expect(JSON.stringify(leido!.routingRules)).toBe(JSON.stringify(enviadas));
  });

  it('el administrador también los gestiona; el gerente no, y no ve las reglas; editar y volver a las del negocio se guarda', async () => {
    const c = await cuenta({ ...GENTE, Ada: 'ADMIN' });
    const [ada, gina] = [await c.como('Ada'), await c.como('Gina')];
    const equipo = (await ada('post', '/teams').send({ name: 'Ventas' }).expect(201)).body.id as string;
    await ada('patch', `/teams/${equipo}`).send({ name: 'Comercial', userIds: [c.ids.Ana] }).expect(200);
    await ada('put', `/teams/${equipo}/rules`).send({ reglas: reglas({ noReciben: [c.ids.Ana] }) }).expect(200);
    const ver = async (quien: typeof ada) => ((await quien('get', '/teams').expect(200)).body as { name: string; userIds: string[]; routingRules: { noReciben: string[] } | null }[])[0]!;
    expect((await ver(ada)).routingRules?.noReciben).toEqual([c.ids.Ana]);
    expect(await ver(gina)).toMatchObject({ name: 'Comercial', userIds: [c.ids.Ana], routingRules: null });
    await gina('patch', `/teams/${equipo}`).send({ name: 'Otro' }).expect(403);
    await gina('delete', `/teams/${equipo}`).expect(403);
    await ada('put', `/teams/${equipo}/rules`).send({ reglas: null }).expect(200);
    expect((await ver(ada)).routingRules).toBeNull();
    const ajena = await cuenta({ Zoe: 'OWNER' });
    const suCanal = await ajena.canal('suyo');
    await ada('post', '/teams').send({ name: 'Con canal ajeno', channelIds: [suCanal] }).expect(400);
    await ada('patch', `/teams/${equipo}`).send({ name: 'Comercial', channelIds: [suCanal] }).expect(400);
  });

  it('la imagen del equipo es un JPEG pequeño: se guarda, se conserva al editar sin mandarla y se quita con null; no acepta enlaces', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const imagen = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', image: imagen }).expect(201)).body.id as string;
    const leida = async () => ((await olga('get', '/teams').expect(200)).body as { image: string | null }[])[0]!.image;
    expect(await leida()).toBe(imagen);
    await olga('patch', `/teams/${equipo}`).send({ name: 'Comercial' }).expect(200);
    expect(await leida()).toBe(imagen);
    await olga('patch', `/teams/${equipo}`).send({ name: 'Comercial', image: 'https://ejemplo.com/a.jpg' }).expect(400);
    await olga('patch', `/teams/${equipo}`).send({ name: 'Comercial', image: 'data:image/svg+xml;base64,PHN2Zz4=' }).expect(400);
    await olga('patch', `/teams/${equipo}`).send({ name: 'Comercial', image: `data:image/jpeg;base64,/9j/${'A'.repeat(60_000)}` }).expect(400);
    expect(await leida()).toBe(imagen);
    await olga('patch', `/teams/${equipo}`).send({ name: 'Comercial', image: null }).expect(200);
    expect(await leida()).toBeNull();
  });

  it('las cifras cuentan clientes como Contactos y la exportación respeta el equipo', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Ana] }).expect(201)).body.id as string;
    await prisma.person.create({ data: { accountId: c.accountId, name: 'Importada sin chat', ownerId: c.ids.Ana } });
    await c.chat();
    expect((await olga('get', '/teams/stats').expect(200)).body[0]).toMatchObject({ clientes: 1, abiertos: 0 });
    const csv = (await olga('post', '/contacts/export').send({ teamIds: [equipo], columns: ['name'], format: 'csv' }).expect((r) => expect(r.status).toBeLessThan(300))).text;
    expect(csv).toContain('Importada sin chat');
    expect(csv).not.toContain('Cliente 1');
  });

  it('el equipo puesto en el chat manda sobre el de su canal, y sin reparto de nuevos igual queda en el de su canal', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const canal = await c.canal('ventas');
    const ventas = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Ana], channelIds: [canal] }).expect(201)).body.id as string;
    const soporte = (await olga('post', '/teams').send({ name: 'Soporte', userIds: [c.ids.Beto] }).expect(201)).body.id as string;
    expect(await entregar(c.accountId, (await c.chat({ channelId: canal, teamId: soporte })).id)).toEqual({ assigneeId: c.ids.Beto, teamId: soporte });
    const person = await prisma.person.create({ data: { accountId: c.accountId, name: 'Cliente nuevo' } });
    await prisma.aiAgentConfig.create({ data: { accountId: c.accountId, enabled: false } });
    await app.get(InboxService).ingestInbound({ accountId: c.accountId, channelId: canal, externalMessageId: randomUUID(), timestamp: new Date(), type: 'TEXT', body: 'Hola' } as never, person.id);
    await new Promise((r) => setTimeout(r, 800));
    expect(await prisma.conversation.findFirstOrThrow({ where: { personId: person.id } })).toMatchObject({ teamId: ventas, assigneeId: null });
  });

  it('pasar un chat conserva a quien ya es del equipo; al cambiar de manos el reloj empieza de cero; sin nadie queda esperando', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const soporte = (await olga('post', '/teams').send({ name: 'Soporte', userIds: [c.ids.Caro, c.ids.Beto] }).expect(201)).body.id as string;
    const vacio = (await olga('post', '/teams').send({ name: 'Cobros' }).expect(201)).body.id as string;
    const suyo = await c.chat({ assigneeId: c.ids.Caro });
    await olga('patch', `/conversations/${suyo.id}/team`).send({ teamId: soporte }).expect(200);
    expect((await delChat(suyo.id)).assigneeId).toBe(c.ids.Caro);
    const porVencer = new Date(Date.now() + 30_000);
    const corriendo = await c.chat({ assigneeId: c.ids.Ana, awaitingSince: new Date(Date.now() - 9 * 60_000) });
    await prisma.conversation.update({ where: { id: corriendo.id }, data: { slaDueAt: porVencer } });
    await olga('patch', `/conversations/${corriendo.id}/team`).send({ teamId: soporte }).expect(200);
    const nuevo = await prisma.conversation.findUniqueOrThrow({ where: { id: corriendo.id } });
    expect(nuevo.slaDueAt!.getTime()).toBeGreaterThan(porVencer.getTime() + 60_000);
    const callado = await c.chat({ assigneeId: c.ids.Ana });
    await olga('patch', `/conversations/${callado.id}/team`).send({ teamId: vacio }).expect(200);
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id: callado.id } })).awaitingSince).not.toBeNull();
  });

  it('el turno del equipo no mueve el del negocio; el respaldo del negocio sirve y borrarlo no bloquea guardar', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const solo = (await olga('post', '/teams').send({ name: 'Solo Caro', userIds: [c.ids.Caro] }).expect(201)).body.id as string;
    await olga('put', '/routing/rules').send(reglas({ modo: 'turnos' })).expect(200);
    const delNegocio: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      delNegocio.push((await entregar(c.accountId, (await c.chat()).id)).assigneeId);
      await entregar(c.accountId, (await c.chat({ teamId: solo })).id);
    }
    // Reciben asesores y gerentes: tres turnos seguidos del negocio son tres personas distintas.
    expect(new Set(delNegocio).size).toBe(3);

    await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: { in: [c.ids.Ana!, c.ids.Beto!, c.ids.Gina!] } }, data: { presence: 'OFFLINE' } });
    await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Caro! }, data: { presence: 'ONLINE', role: 'ADMIN' } });
    await olga('put', '/routing/rules').send(reglas({ siNadie: solo })).expect(200);
    await olga('put', `/teams/${solo}/rules`).send({ reglas: reglas() }).expect(200);
    expect(await entregar(c.accountId, (await c.chat()).id)).toEqual({ assigneeId: c.ids.Caro, teamId: solo });

    const otro = (await olga('post', '/teams').send({ name: 'Otro' }).expect(201)).body.id as string;
    await olga('put', `/teams/${otro}/rules`).send({ reglas: reglas({ siNadie: solo }) }).expect(200);
    await olga('delete', `/teams/${solo}`).expect(204);
    const negocio = (await olga('get', '/routing/rules').expect(200)).body as ReglasDeReparto;
    expect(negocio.siNadie).toBeNull();
    await olga('put', '/routing/rules').send(negocio).expect(200);
    const [queda] = (await olga('get', '/teams').expect(200)).body as { routingRules: ReglasDeReparto }[];
    expect(queda!.routingRules.siNadie).toBeNull();
  });

  it('las reglas del equipo mandan también al ausentarse y al contestar primero', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Ana, c.ids.Beto] }).expect(201)).body.id as string;
    await olga('put', `/teams/${equipo}/rules`).send({ reglas: reglas({ alDesconectarse: 'pasa' }) }).expect(200);
    const delEquipo = await c.chat({ teamId: equipo, assigneeId: c.ids.Ana, awaitingSince: new Date() });
    const suelto = await c.chat({ assigneeId: c.ids.Ana, awaitingSince: new Date() });
    await prisma.membership.updateMany({ where: { accountId: c.accountId, userId: c.ids.Ana! }, data: { presence: 'OFFLINE' } });
    await routing.pasarPorAusencia(c.accountId, c.ids.Ana!);
    expect((await delChat(delEquipo.id)).assigneeId).toBe(c.ids.Beto);
    expect((await delChat(suelto.id)).assigneeId).toBe(c.ids.Ana);

    await olga('put', `/teams/${equipo}/rules`).send({ reglas: reglas({ modo: 'primero' }) }).expect(200);
    const libre = await c.chat({ teamId: equipo, awaitingSince: new Date() });
    await prisma.conversation.update({ where: { id: libre.id }, data: { lastInboundAt: new Date() } });
    // Sin teléfono no hay a quién escribirle.
    await prisma.personIdentifier.create({ data: { accountId: c.accountId, personId: libre.personId, type: 'PHONE', value: `+57300${String(Date.now()).slice(-7)}`, scope: '', method: 'EXACT' } });
    const beto = await c.como('Beto');
    await beto('post', `/conversations/${libre.id}/messages`).send({ type: 'TEXT', body: 'Te atiendo' }).expect(201);
    await new Promise((r) => setTimeout(r, 800));
    expect(await prisma.assignmentLog.count({ where: { conversationId: libre.id, toUserId: c.ids.Beto } })).toBe(1);
  });

  it('un chat que acaba de entrar toma el equipo de su canal', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const canal = await c.canal('ventas');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Caro], channelIds: [canal] }).expect(201)).body.id as string;
    await olga('put', '/routing/rules').send(reglas({ repartirNuevos: true })).expect(200);
    const person = await prisma.person.create({ data: { accountId: c.accountId, name: 'Cliente nuevo' } });
    await prisma.aiAgentConfig.create({ data: { accountId: c.accountId, enabled: false } });
    await app.get(InboxService).ingestInbound({ accountId: c.accountId, channelId: canal, externalMessageId: randomUUID(), timestamp: new Date(), type: 'TEXT', body: 'Hola' } as never, person.id);
    await new Promise((r) => setTimeout(r, 800));
    const nuevo = await prisma.conversation.findFirstOrThrow({ where: { personId: person.id } });
    expect([nuevo.teamId, nuevo.assigneeId]).toEqual([equipo, c.ids.Caro]);
  });

  it('pasar un chat a un equipo lo deja con alguien de él, o sin asignar y con nota', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const soporte = (await olga('post', '/teams').send({ name: 'Soporte', userIds: [c.ids.Caro] }).expect(201)).body.id as string;
    const vacio = (await olga('post', '/teams').send({ name: 'Cobros' }).expect(201)).body.id as string;
    const ana = await c.como('Ana');
    const chat = await c.chat({ assigneeId: c.ids.Ana });
    await ana('patch', `/conversations/${chat.id}/team`).send({ teamId: soporte }).expect(200);
    expect(await delChat(chat.id)).toEqual({ assigneeId: c.ids.Caro, teamId: soporte });
    expect(await notas(chat.id)).toContain('👥 Ana pasó el chat al equipo Soporte.');
    // Ya no es suyo: no puede volver a moverlo.
    await ana('patch', `/conversations/${chat.id}/team`).send({ teamId: null }).expect(404);
    await olga('patch', `/conversations/${chat.id}/team`).send({ teamId: vacio }).expect(200);
    expect(await delChat(chat.id)).toEqual({ assigneeId: null, teamId: vacio });
    expect(await notas(chat.id)).toContain('🕓 No había nadie disponible: el chat quedó sin asignar.');
    const observadora = await c.como('Vera');
    await observadora('patch', `/conversations/${chat.id}/team`).send({ teamId: soporte }).expect(403);
  });

  it('sin nadie disponible pasa al equipo de respaldo', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const vacio = (await olga('post', '/teams').send({ name: 'Ventas' }).expect(201)).body.id as string;
    const respaldo = (await olga('post', '/teams').send({ name: 'Soporte', userIds: [c.ids.Caro] }).expect(201)).body.id as string;
    await olga('put', `/teams/${vacio}/rules`).send({ reglas: reglas({ siNadie: respaldo }) }).expect(200);
    const chat = await c.chat({ teamId: vacio });
    expect(await entregar(c.accountId, chat.id)).toEqual({ assigneeId: c.ids.Caro, teamId: respaldo });
    expect(await notas(chat.id)).toContain('🔁 Sin nadie disponible: el chat pasó al equipo Soporte.');
  });

  it('con «el primero que responde» en un equipo, solo su gente ve por tomar esos chats', async () => {
    const c = await cuenta(GENTE);
    const olga = await c.como('Olga');
    const equipo = (await olga('post', '/teams').send({ name: 'Ventas', userIds: [c.ids.Ana] }).expect(201)).body.id as string;
    await olga('put', `/teams/${equipo}/rules`).send({ reglas: reglas({ modo: 'primero' }) }).expect(200);
    const delEquipo = await c.chat({ teamId: equipo, awaitingSince: new Date() });
    const sinEquipo = await c.chat({ awaitingSince: new Date() });
    const ana = await c.como('Ana');
    const beto = await c.como('Beto');
    await ana('get', `/conversations/${delEquipo.id}`).expect(200);
    await ana('get', `/conversations/${sinEquipo.id}`).expect(404);
    await beto('get', `/conversations/${delEquipo.id}`).expect(404);
    // Y al revés: el negocio reparte así y el equipo no.
    await olga('put', '/routing/rules').send(reglas({ modo: 'primero' })).expect(200);
    await olga('put', `/teams/${equipo}/rules`).send({ reglas: reglas() }).expect(200);
    await ana('get', `/conversations/${delEquipo.id}`).expect(404);
    await ana('get', `/conversations/${sinEquipo.id}`).expect(200);
  });
});
