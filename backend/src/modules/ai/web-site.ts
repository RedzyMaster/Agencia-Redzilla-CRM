import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { gunzipSync, inflateSync } from 'node:zlib';
import { Injectable } from '@nestjs/common';
import { isPrivateAddress } from '../contacts/source-url.js';
import { MARCA_RECORTADO } from './agent.prompts.js';
import { leerPagina } from './web-page.js';

export const MAX_PAGINAS = 30;
/** Cuánto texto se guarda de un sitio: deja sitio para algún archivo más dentro de lo que la IA recibe. */
export const MAX_TEXTO_DEL_SITIO = 18_000;
const MAX_BYTES_PAGINA = 2 * 1024 * 1024;
const MS_POR_PAGINA = 10_000;
const MS_POR_SITIO = 90_000;
const MAX_SALTOS = 5;
const NO_ES_PAGINA = /\.(?:jpe?g|png|gif|webp|svg|ico|pdf|zip|rar|mp3|mp4|mov|avi|docx?|xlsx?|pptx?|css|js|json|xml|txt)$/i;

export interface PaginaLeida {
  url: string;
  /** READY, CUT (entró en parte) o FAILED */
  estado: 'READY' | 'CUT' | 'FAILED';
  motivo?: string;
}

export interface Descarga {
  /** Donde terminó, después de las redirecciones. */
  url: string;
  html: string;
}

export class PaginaIlegible extends Error {}

const INTERNA = 'Esa dirección es interna y no se puede visitar';

/** La dirección, completada y revisada en su forma; `null` si no sirve. No comprueba a dónde resuelve: eso se hace al conectar. */
export function direccionWeb(texto: string): URL | null {
  const limpio = texto.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(limpio) ? limpio : `https://${limpio}`);
  } catch {
    return null;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!net.isIP(host) && !host.includes('.')) return null;
  url.hash = '';
  return url;
}

/** ¿Es una IP interna escrita a mano? Esas no pasan por el DNS. */
export const esInterna = (url: URL) => {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  return net.isIP(host) ? isPrivateAddress(host) : /(?:^|\.)(?:localhost|local|internal)$/i.test(host);
};

/** `lookup` que se niega a conectar con direcciones privadas: se mira al conectar, así no sirve cambiar el DNS después. */
const lookupPublico = ((hostname: string, options: dns.LookupOptions, callback: (...args: unknown[]) => void) => {
  dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    const lista = addresses as dns.LookupAddress[];
    if (!lista.length || lista.some((a) => isPrivateAddress(a.address))) return callback(new PaginaIlegible(INTERNA));
    if (options.all) return callback(null, lista);
    return callback(null, lista[0].address, lista[0].family);
  });
}) as unknown as net.LookupFunction;

/** Una sola petición, sin seguir redirecciones. `lookup` solo se cambia en las pruebas. */
export function pedir(url: URL, ms: number, lookup: net.LookupFunction = lookupPublico): Promise<{ redirige: string } | { html: string }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'https:' ? https : http;
    // Sin reutilizar conexiones: cada una se vuelve a resolver y a comprobar.
    const req = lib.request(url, { method: 'GET', agent: false, lookup, headers: { 'user-agent': 'RedzySiteReader/1.0', accept: 'text/html,text/plain', 'accept-encoding': 'identity' } });
    // Tope de reloj, no de silencio: un servidor que gotea un byte cada tanto no se queda la conexión.
    // Falla por sí mismo, sin esperar a que la conexión avise: hay respuestas tras las que no avisa nunca.
    const reloj = setTimeout(() => {
      fallar(new PaginaIlegible('La página tardó demasiado en responder'));
      req.destroy();
    }, ms);
    const fallar = (e: Error) => {
      clearTimeout(reloj);
      reject(e instanceof PaginaIlegible ? e : new PaginaIlegible('No se pudo abrir la página'));
    };
    req.on('error', fallar);
    // «101 Cambiando de protocolo»: no es una página.
    req.on('upgrade', (_res, socket) => {
      socket.destroy();
      fallar(new PaginaIlegible('No se pudo abrir la página'));
    });
    req.on('response', (res) => {
      const estado = res.statusCode ?? 0;
      const tipo = String(res.headers['content-type'] ?? '');
      const cortar = (motivo: string) => {
        req.destroy();
        fallar(new PaginaIlegible(motivo));
      };
      if (estado >= 300 && estado < 400 && res.headers.location) {
        clearTimeout(reloj);
        resolve({ redirige: res.headers.location });
        // El cuerpo de una redirección no se descarga: podría no terminar nunca.
        req.destroy();
        return;
      }
      if (estado === 401 || estado === 403) return cortar('La página pide permiso para entrar');
      if (estado === 404) return cortar('Esa página no existe');
      if (estado < 200 || estado >= 300) return cortar(`La página respondió con un error (${estado})`);
      if (tipo && !/text\/(?:html|plain)|application\/xhtml/i.test(tipo)) return cortar('No es una página de texto');
      const trozos: Buffer[] = [];
      let largo = 0;
      res.on('data', (t: Buffer) => {
        largo += t.length;
        if (largo > MAX_BYTES_PAGINA) return cortar('La página pesa demasiado');
        trozos.push(t);
      });
      res.on('error', fallar);
      res.on('end', () => {
        clearTimeout(reloj);
        try {
          let datos: Buffer = Buffer.concat(trozos);
          const comprimida = String(res.headers['content-encoding'] ?? '').toLowerCase();
          if (comprimida === 'gzip') datos = gunzipSync(datos, { maxOutputLength: MAX_BYTES_PAGINA });
          else if (comprimida === 'deflate') datos = inflateSync(datos, { maxOutputLength: MAX_BYTES_PAGINA });
          else if (comprimida && comprimida !== 'identity' && comprimida !== 'none') throw new Error('compresión que no se entiende');
          const juego = /charset=["']?([\w-]+)/i.exec(tipo)?.[1] ?? /<meta[^<>]{0,200}charset=["']?([\w-]+)/i.exec(datos.subarray(0, 4000).toString('latin1'))?.[1];
          let decodificador: TextDecoder;
          try {
            decodificador = new TextDecoder(juego ?? 'utf-8');
          } catch {
            decodificador = new TextDecoder();
          }
          resolve({ html: decodificador.decode(datos) });
        } catch {
          reject(new PaginaIlegible('No se pudo leer la página'));
        }
      });
    });
    req.end();
  });
}

/** Trae páginas de internet. Aparte del recorrido para poder cambiarlo en las pruebas. */
@Injectable()
export class DescargaDePaginas {
  async traer(desde: URL, ms = MS_POR_PAGINA): Promise<Descarga> {
    const limite = Date.now() + ms;
    let url = desde;
    for (let salto = 0; salto <= MAX_SALTOS; salto++) {
      if (esInterna(url)) throw new PaginaIlegible(INTERNA);
      const r = await this.pedir(url, Math.max(1000, limite - Date.now()));
      if ('html' in r) return { url: url.toString(), html: r.html };
      const sigue = direccionWeb(new URL(r.redirige, url).toString());
      if (!sigue) throw new PaginaIlegible('La página redirige a una dirección que no se puede visitar');
      url = sigue;
    }
    throw new PaginaIlegible('La página redirige demasiadas veces');
  }

  protected pedir(url: URL, ms: number) {
    return pedir(url, ms);
  }
}

/**
 * Turnos para leer sitios: unos pocos a la vez en el servidor y uno por empresa. Los demás esperan, no fallan,
 * y una empresa con muchos sitios no deja sin turno a las otras.
 */
export class ColaDeLecturas {
  private readonly espera: { cuenta: string; empezar: () => void }[] = [];
  private readonly activas = new Set<string>();

  constructor(private readonly aLaVez: number) {}

  async turno<T>(cuenta: string, tarea: () => Promise<T>): Promise<T> {
    await new Promise<void>((empezar) => {
      this.espera.push({ cuenta, empezar });
      this.avanzar();
    });
    try {
      return await tarea();
    } finally {
      this.activas.delete(cuenta);
      // La que acaba de leer pasa al final: con muchos sitios en cola no adelanta a las demás.
      this.espera.sort((a, b) => Number(a.cuenta === cuenta) - Number(b.cuenta === cuenta));
      this.avanzar();
    }
  }

  private avanzar() {
    for (let i = 0; i < this.espera.length && this.activas.size < this.aLaVez; ) {
      const { cuenta, empezar } = this.espera[i];
      if (this.activas.has(cuenta)) i++;
      else {
        this.espera.splice(i, 1);
        this.activas.add(cuenta);
        empezar();
      }
    }
  }
}

const dominio = (url: URL) => url.hostname.replace(/^www\./, '');

export interface Sitio {
  texto: string;
  paginas: PaginaLeida[];
}

/**
 * Lee las direcciones dadas. Con `todo`, además sigue los enlaces del mismo dominio desde la primera, hasta 30 páginas.
 * Los menús y pies que se repiten de una página a otra se guardan una sola vez, y el espacio se reparte entre todas.
 */
export async function leerSitio(descarga: DescargaDePaginas, direcciones: URL[], todo: boolean): Promise<Sitio> {
  const limite = Date.now() + MS_POR_SITIO;
  const cola = [...direcciones];
  const vistas = new Set(cola.map(String));
  const paginas: PaginaLeida[] = [];
  const leidas: { pagina: PaginaLeida; titulo: string; lineas: string[] }[] = [];
  const repetidas = new Set<string>();

  for (let i = 0; i < cola.length && paginas.length < MAX_PAGINAS; i++) {
    const url = cola[i];
    const quedan = limite - Date.now();
    if (quedan <= 0) {
      if (!todo) paginas.push({ url: url.toString(), estado: 'FAILED', motivo: 'No dio tiempo de leerla' });
      continue;
    }
    try {
      const bajada = await descarga.traer(url, Math.min(MS_POR_PAGINA, Math.max(1000, quedan)));
      const final = new URL(bajada.url);
      if (todo && dominio(final) !== dominio(direcciones[0])) {
        // Solo la primera se anota: un enlace que sale del sitio simplemente no es parte de él.
        if (i === 0) paginas.push({ url: url.toString(), estado: 'FAILED', motivo: `Lleva a otro sitio (${final.hostname}): escribe esa dirección` });
        continue;
      }
      // Dos enlaces que acaban en la misma página.
      if (final.toString() !== url.toString()) {
        if (vistas.has(final.toString()) && todo) continue;
        vistas.add(final.toString());
      }
      const leida = leerPagina(bajada.html);
      // Solo menús y pies: en el resto, dos servicios pueden costar y durar lo mismo.
      const lineas = leida.lineas.filter((l) => !(leida.marco.has(l) && repetidas.has(l)));
      for (const l of leida.marco) repetidas.add(l);
      const pagina: PaginaLeida = leida.lineas.length ? { url: url.toString(), estado: 'READY' } : { url: url.toString(), estado: 'FAILED', motivo: 'No tiene texto que leer (puede que se arme en el navegador)' };
      paginas.push(pagina);
      if (lineas.length) leidas.push({ pagina, titulo: leida.titulo, lineas });
      if (!todo) continue;
      for (const enlace of leida.enlaces) {
        if (cola.length >= MAX_PAGINAS * 4) break;
        let destino: URL | null;
        try {
          destino = direccionWeb(new URL(enlace, final).toString());
        } catch {
          continue;
        }
        if (!destino || dominio(destino) !== dominio(direcciones[0]) || NO_ES_PAGINA.test(destino.pathname) || vistas.has(destino.toString())) continue;
        vistas.add(destino.toString());
        cola.push(destino);
      }
    } catch (e) {
      paginas.push({ url: url.toString(), estado: 'FAILED', motivo: e instanceof PaginaIlegible ? e.message : 'No se pudo abrir la página' });
    }
  }

  let libre = MAX_TEXTO_DEL_SITIO;
  let texto = '';
  leidas.forEach(({ pagina, titulo, lineas }, i) => {
    // Sin `#` al principio: el texto de una página no puede hacerse pasar por una sección de las instrucciones.
    const entero = `[${titulo || new URL(pagina.url).pathname}] ${pagina.url}\n${lineas.map((l) => l.replace(/^#+\s*/, '')).join('\n')}\n\n`;
    // Lo que no use una página corta queda para las siguientes.
    const parte = Math.floor(libre / (leidas.length - i));
    const cabe = entero.length <= parte ? entero : `${entero.slice(0, Math.max(0, parte - MARCA_RECORTADO.length - 2))}${MARCA_RECORTADO}\n\n`;
    if (cabe !== entero) pagina.estado = 'CUT';
    texto += cabe;
    libre -= cabe.length;
  });
  return { texto: texto.trim(), paginas };
}
