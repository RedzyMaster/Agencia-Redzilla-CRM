import { Controller, Delete, Get, Patch, Post, Put, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterEach, describe, expect, it } from 'vitest';
import { applyPuertaPorDireccion, corsPorDireccion, esHostAdmin, hostDeLaPeticion, llegoPorElAdmin, pudoLlegarPorElAdmin } from './direccion-admin.js';

const CLIENTES = 'redzy.ejemplo.test';
const ADMIN = `admin.${CLIENTES}`;
const APP_URL = `https://${CLIENTES}`;
/** Así llega a la API, en producción, una petición que dio un rodeo por la web: otro `Host` y el original reenviado. */
const INTERNO = 'redzilla-backend:4000';

describe('reconocer la dirección del administrador (X6)', () => {
  it('solo un nombre que empieza por «admin.» es el administrador, con o sin puerto y sin importar mayúsculas', () => {
    for (const si of [ADMIN, `${ADMIN}:443`, 'admin.localhost:3338', 'ADMIN.Redzy.App']) expect(esHostAdmin(si), si).toBe(true);
    for (const no of [CLIENTES, 'localhost:4338', 'administrador.redzy.app', 'app.admin.redzy.app', 'redzy.app.admin.', '', undefined, null]) expect(esHostAdmin(no), String(no)).toBe(false);
  });

  it('en producción solo cuenta «Host»: nadie se hace pasar por el administrador con X-Forwarded-Host', () => {
    const cabeceras = { host: CLIENTES, 'x-forwarded-host': ADMIN };
    expect(hostDeLaPeticion(cabeceras, 'production')).toBe(CLIENTES);
    expect(llegoPorElAdmin(cabeceras, 'production')).toBe(false);
    expect(llegoPorElAdmin({ host: ADMIN, 'x-forwarded-host': CLIENTES }, 'production')).toBe(true);
  });

  it('fuera de producción vale X-Forwarded-Host, que es como llega desde la web en desarrollo', () => {
    expect(hostDeLaPeticion({ host: 'localhost:4338', 'x-forwarded-host': 'admin.localhost:3338' }, 'development')).toBe('admin.localhost:3338');
    expect(llegoPorElAdmin({ host: 'localhost:4338', 'x-forwarded-host': 'admin.localhost:3338' }, 'development')).toBe(true);
    expect(llegoPorElAdmin({ host: 'localhost:4338', 'x-forwarded-host': 'localhost:3338' }, 'test')).toBe(false);
    // Sin reenvío se usa «Host»; con varios valores, el primero.
    expect(llegoPorElAdmin({ host: 'admin.localhost:4338' }, 'development')).toBe(true);
    expect(hostDeLaPeticion({ host: 'localhost:4338', 'x-forwarded-host': 'admin.localhost:3338, otro.test' }, 'development')).toBe('admin.localhost:3338');
    expect(hostDeLaPeticion({}, 'development')).toBe('');
  });

  it('para cerrar lo de clientes basta con que «Host» o «X-Forwarded-Host» nombren al administrador, en cualquier entorno', () => {
    expect(pudoLlegarPorElAdmin({ host: ADMIN })).toBe(true);
    // Con las dos cabeceras basta una: «Host» del administrador cierra aunque lo reenviado diga clientes, y al revés.
    expect(pudoLlegarPorElAdmin({ host: ADMIN, 'x-forwarded-host': CLIENTES })).toBe(true);
    expect(pudoLlegarPorElAdmin({ host: CLIENTES, 'x-forwarded-host': ADMIN })).toBe(true);
    // El rodeo por la web en producción: la API ve su nombre interno y el original llega reenviado.
    expect(pudoLlegarPorElAdmin({ host: INTERNO, 'x-forwarded-host': ADMIN })).toBe(true);
    expect(llegoPorElAdmin({ host: INTERNO, 'x-forwarded-host': ADMIN }, 'production')).toBe(false);
    expect(pudoLlegarPorElAdmin({ host: CLIENTES, 'x-forwarded-host': `${CLIENTES}, ${ADMIN}` })).toBe(true);
    expect(pudoLlegarPorElAdmin({ host: CLIENTES, 'x-forwarded-host': [CLIENTES, ADMIN] })).toBe(true);
    for (const no of [{ host: CLIENTES }, { host: INTERNO, 'x-forwarded-host': CLIENTES }, { host: 'administrador.redzy.app', 'x-forwarded-host': 'app.admin.redzy.app' }, {}]) expect(pudoLlegarPorElAdmin(no), JSON.stringify(no)).toBe(false);
  });
});

@Controller('admin-auth')
class IngresoAdmin {
  @Post('login')
  login() {
    return { donde: 'admin-auth' };
  }
}
@Controller('admin')
class Operador {
  @Get('accounts')
  cuentas() {
    return { donde: 'admin' };
  }
  @Put('accounts/:id')
  cambiar() {
    return { donde: 'admin' };
  }
  @Patch('accounts/:id')
  retocar() {
    return { donde: 'admin' };
  }
  @Delete('accounts/:id')
  borrar() {
    return { donde: 'admin' };
  }
}
@Controller('administrar')
class Parecida {
  @Get()
  ver() {
    return { donde: 'administrar' };
  }
}
@Controller('auth')
class IngresoClientes {
  @Post('login')
  login() {
    return { donde: 'auth' };
  }
  @Put('perfil')
  cambiar() {
    return { donde: 'auth' };
  }
  @Patch('perfil')
  retocar() {
    return { donde: 'auth' };
  }
  @Delete('perfil')
  borrar() {
    return { donde: 'auth' };
  }
}
@Controller('auth/register')
class Registro {
  @Post()
  crear() {
    return { donde: 'registro' };
  }
}
@Controller('webhooks')
class Avisos {
  @Post('whatsapp')
  recibir() {
    return { donde: 'webhooks' };
  }
}
@Controller('webchat')
class Webchat {
  @Post('mensaje')
  recibir() {
    return { donde: 'webchat' };
  }
}
@Controller('v1/people')
class ApiPublica {
  @Get()
  listar() {
    return { donde: 'v1' };
  }
}
@Controller('dev')
class Desarrollo {
  @Post('simulate')
  simular() {
    return { donde: 'dev' };
  }
}
@Controller('conversations')
class DeUnaCuenta {
  @Get()
  listar() {
    return { donde: 'conversations' };
  }
}
@Controller('health')
class Salud {
  @Get()
  ver() {
    return { status: 'ok' };
  }
}

/** Una API de verdad (Nest sobre Express, con el prefijo /api) con rutas de cada clase, sin base de datos. */
async function levantar(o: { exigida: boolean; nodeEnv?: string }): Promise<INestApplication<App>> {
  const modulo = await Test.createTestingModule({
    controllers: [IngresoAdmin, Operador, Parecida, IngresoClientes, Registro, Avisos, Webchat, ApiPublica, Desarrollo, DeUnaCuenta, Salud],
  }).compile();
  const app = modulo.createNestApplication<NestExpressApplication>();
  const nodeEnv = o.nodeEnv ?? 'production';
  applyPuertaPorDireccion(app, { exigida: o.exigida, nodeEnv });
  app.setGlobalPrefix('api');
  app.enableCors(corsPorDireccion({ origin: APP_URL, credentials: true }));
  await app.init();
  return app as unknown as INestApplication<App>;
}

type Metodo = 'get' | 'post' | 'put' | 'patch' | 'delete';
const SOLO_ADMIN: [Metodo, string][] = [['post', '/api/admin-auth/login'], ['get', '/api/admin/accounts']];
const SOLO_CLIENTES: [Metodo, string][] = [
  ['post', '/api/auth/login'],
  ['post', '/api/auth/register'],
  ['post', '/api/webhooks/whatsapp'],
  ['post', '/api/webchat/mensaje'],
  ['get', '/api/v1/people'],
  ['post', '/api/dev/simulate'],
];
const EN_LAS_DOS: [Metodo, string][] = [['get', '/api/health'], ['get', '/api/conversations'], ['get', '/api/administrar']];

describe('puerta por dirección (X6)', () => {
  let app: INestApplication<App>;
  const pedir = (metodo: Metodo, ruta: string, host: string, extra: Record<string, string> = {}) => {
    let r = request(app.getHttpServer())[metodo](ruta).set('Host', host);
    for (const [k, v] of Object.entries(extra)) r = r.set(k, v);
    return r;
  };
  const estado = async (metodo: Metodo, ruta: string, host: string, extra?: Record<string, string>) => (await pedir(metodo, ruta, host, extra)).status;
  const abre = (s: number) => s === 200 || s === 201;

  afterEach(async () => {
    await app?.close();
  });

  it('con el interruptor apagado todo responde en las dos direcciones, como antes', async () => {
    app = await levantar({ exigida: false });
    for (const [m, ruta] of [...SOLO_ADMIN, ...SOLO_CLIENTES, ...EN_LAS_DOS]) {
      expect(abre(await estado(m, ruta, CLIENTES)), `${ruta} en clientes`).toBe(true);
      expect(abre(await estado(m, ruta, ADMIN)), `${ruta} en admin`).toBe(true);
    }
  });

  it('encendido: el ingreso y las rutas del administrador solo existen en su dirección', async () => {
    app = await levantar({ exigida: true });
    for (const [m, ruta] of SOLO_ADMIN) {
      expect(await estado(m, ruta, CLIENTES), `${ruta} en clientes`).toBe(404);
      expect(abre(await estado(m, ruta, ADMIN)), `${ruta} en admin`).toBe(true);
    }
  });

  it('encendido: el ingreso de clientes, el registro, los avisos y la API pública no existen en la dirección del administrador', async () => {
    app = await levantar({ exigida: true });
    for (const [m, ruta] of SOLO_CLIENTES) {
      expect(await estado(m, ruta, ADMIN), `${ruta} en admin`).toBe(404);
      expect(abre(await estado(m, ruta, CLIENTES)), `${ruta} en clientes`).toBe(true);
    }
  });

  it('encendido: lo demás (salud, rutas de una cuenta, una ruta de nombre parecido) responde en las dos', async () => {
    app = await levantar({ exigida: true });
    for (const [m, ruta] of EN_LAS_DOS) {
      expect(await estado(m, ruta, CLIENTES), `${ruta} en clientes`).toBe(200);
      expect(await estado(m, ruta, ADMIN), `${ruta} en admin`).toBe(200);
    }
  });

  it('el rechazo es un 404 en español, sin decir qué hay al otro lado', async () => {
    app = await levantar({ exigida: true });
    const res = await pedir('post', '/api/admin-auth/login', CLIENTES);
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toEqual({ statusCode: 404, message: 'No existe', error: 'Not Found' });
  });

  it('no se salta con mayúsculas, barra final ni consulta: se compara igual que al enrutar', async () => {
    app = await levantar({ exigida: true });
    for (const ruta of ['/API/Admin-Auth/Login', '/api/admin-auth/login/', '/api/admin-auth/login?x=1', '/Api/ADMIN-AUTH/login']) {
      expect(await estado('post', ruta, CLIENTES), ruta).toBe(404);
    }
    for (const ruta of ['/API/ADMIN/accounts', '/api/admin/accounts/', '/api/Admin/Accounts?x=1']) expect(await estado('get', ruta, CLIENTES), ruta).toBe(404);
    for (const ruta of ['/API/AUTH/login', '/api/Auth/Login/', '/api/WEBHOOKS/whatsapp', '/api/V1/people']) {
      expect(await estado(ruta.toLowerCase().includes('v1') ? 'get' : 'post', ruta, ADMIN), ruta).toBe(404);
    }
    // Y lo que sí debe abrir, abre también con esas variantes: la puerta no se pasa de estricta.
    expect(abre(await estado('post', '/API/Admin-Auth/Login', ADMIN))).toBe(true);
    expect(abre(await estado('post', '/api/AUTH/login/', CLIENTES))).toBe(true);
  });

  it('la puerta vale para todos los métodos, no solo para leer y crear', async () => {
    app = await levantar({ exigida: true });
    for (const m of ['put', 'patch', 'delete'] as const) {
      expect(await estado(m, '/api/admin/accounts/a1', CLIENTES), `${m} admin en clientes`).toBe(404);
      expect(await estado(m, '/api/admin/accounts/a1', ADMIN), `${m} admin en admin`).toBe(200);
      expect(await estado(m, '/api/auth/perfil', ADMIN), `${m} auth en admin`).toBe(404);
      expect(await estado(m, '/api/auth/perfil', CLIENTES), `${m} auth en clientes`).toBe(200);
    }
  });

  it('en producción X-Forwarded-Host no abre la puerta del administrador en la dirección de clientes', async () => {
    app = await levantar({ exigida: true, nodeEnv: 'production' });
    for (const [m, ruta] of SOLO_ADMIN) expect(await estado(m, ruta, CLIENTES, { 'x-forwarded-host': ADMIN }), ruta).toBe(404);
  });

  it('el rodeo por la web en producción (Host interno y la dirección del administrador reenviada) no abre nada: ni lo de clientes ni lo del administrador', async () => {
    // admin.<dominio>/API/… no va directo a la API: Traefik lo manda a la web, que lo reenvía con su nombre interno.
    app = await levantar({ exigida: true, nodeEnv: 'production' });
    const rodeo = { 'x-forwarded-host': ADMIN };
    for (const [m, ruta] of [...SOLO_CLIENTES, ...SOLO_ADMIN]) expect(await estado(m, ruta, INTERNO, rodeo), ruta).toBe(404);
    for (const [m, ruta] of EN_LAS_DOS) expect(await estado(m, ruta, INTERNO, rodeo), ruta).toBe(200);
    // El mismo rodeo en la dirección de clientes: lo de clientes sigue abierto y lo del administrador, cerrado.
    const deClientes = { 'x-forwarded-host': CLIENTES };
    for (const [m, ruta] of SOLO_CLIENTES) expect(abre(await estado(m, ruta, INTERNO, deClientes)), ruta).toBe(true);
    for (const [m, ruta] of SOLO_ADMIN) expect(await estado(m, ruta, INTERNO, deClientes), ruta).toBe(404);
    // Y en la propia dirección del administrador, lo de clientes sigue cerrado aunque lo reenviado diga «clientes».
    for (const [m, ruta] of SOLO_CLIENTES) expect(await estado(m, ruta, ADMIN, deClientes), ruta).toBe(404);
    for (const [m, ruta] of SOLO_ADMIN) expect(abre(await estado(m, ruta, ADMIN, deClientes)), ruta).toBe(true);
  });

  it('fuera de producción la dirección llega reenviada por la web (X-Forwarded-Host)', async () => {
    app = await levantar({ exigida: true, nodeEnv: 'development' });
    expect(abre(await estado('post', '/api/admin-auth/login', 'localhost:4338', { 'x-forwarded-host': 'admin.localhost:3338' }))).toBe(true);
    expect(await estado('post', '/api/admin-auth/login', 'localhost:4338', { 'x-forwarded-host': 'localhost:3338' })).toBe(404);
    expect(await estado('post', '/api/auth/login', 'localhost:4338', { 'x-forwarded-host': 'admin.localhost:3338' })).toBe(404);
  });

  describe('CORS por dirección', () => {
    it('en la dirección del administrador la API no da permisos de CORS a nadie, ni a la app de clientes', async () => {
      app = await levantar({ exigida: false });
      for (const origen of [APP_URL, `https://${ADMIN}`, 'https://otro.test']) {
        const res = await pedir('get', '/api/health', ADMIN, { Origin: origen });
        expect(res.status).toBe(200);
        expect(res.headers['access-control-allow-origin'], origen).toBeUndefined();
        expect(res.headers['access-control-allow-credentials'], origen).toBeUndefined();
      }
      const previa = await request(app.getHttpServer()).options('/api/admin/accounts').set('Host', ADMIN).set('Origin', APP_URL).set('Access-Control-Request-Method', 'GET');
      expect(previa.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('en la dirección de clientes sigue como siempre: un solo origen y con credenciales', async () => {
      app = await levantar({ exigida: true });
      const res = await pedir('get', '/api/health', CLIENTES, { Origin: APP_URL });
      expect(res.headers['access-control-allow-origin']).toBe(APP_URL);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('en producción tampoco los da si la dirección del administrador llega reenviada (el rodeo por la web)', async () => {
      app = await levantar({ exigida: true, nodeEnv: 'production' });
      for (const [host, reenviado] of [[INTERNO, ADMIN], [CLIENTES, ADMIN], [ADMIN, CLIENTES]]) {
        const res = await pedir('get', '/api/health', host!, { Origin: APP_URL, 'x-forwarded-host': reenviado! });
        expect(res.headers['access-control-allow-origin'], `${host} ← ${reenviado}`).toBeUndefined();
      }
      const deClientes = await pedir('get', '/api/health', CLIENTES, { Origin: APP_URL, 'x-forwarded-host': CLIENTES });
      expect(deClientes.headers['access-control-allow-origin']).toBe(APP_URL);
    });

    it('la decisión no depende del interruptor', () => {
      const decidir = (host: string, enClientes: { origin: string | boolean; credentials?: boolean }) => new Promise((ok) => corsPorDireccion(enClientes)({ headers: { host } }, (_e, o) => ok(o)));
      const deLaApi = { origin: APP_URL, credentials: true };
      const delTiempoReal = { origin: true, credentials: true };
      return Promise.all([
        expect(decidir(ADMIN, deLaApi)).resolves.toEqual({ origin: false }),
        expect(decidir(CLIENTES, deLaApi)).resolves.toEqual(deLaApi),
        expect(decidir(ADMIN, delTiempoReal)).resolves.toEqual({ origin: false }),
        expect(decidir(CLIENTES, delTiempoReal)).resolves.toEqual(delTiempoReal),
      ]);
    });
  });
});
