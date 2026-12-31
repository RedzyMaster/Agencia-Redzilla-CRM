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

function pedir(url: URL, ms: number): Promise<{ redirige: string } | { html: string }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === 'https:' ? https : http;
    const req = lib.request(url, { method: 'GET', lookup: lookupPublico, headers: { 'user-agent': 'RedzySiteReader/1.0', accept: 'text/html,text/plain', 'accept-encoding': 'identity' } });
    // Tope de reloj, no de silencio: un servidor que gotea un byte cada tanto no se queda la conexión.
    const reloj = setTimeout(() => req.destroy(new PaginaIlegible('La página tardó demasiado en responder')), ms);
    const fallar = (e: Error) => {
      clearTimeout(reloj);
      reject(e instanceof PaginaIlegible ? e : new PaginaIlegible('No se pudo abrir la página'));
    };
    req.on('error', fallar);
    req.on('response', (res) => {
      const estado = res.statusCode ?? 0;
      const tipo = String(res.headers['content-type'] ?? '');
      const cortar = (motivo: string) => {
        req.destroy();
        fallar(new PaginaIlegible(motivo));
      };
      if (estado >= 300 && estado < 400 && res.headers.location) {
        clearTimeout(reloj);
        res.resume();
        return resolve({ redirige: res.headers.location });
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
      const r = await pedir(url, Math.max(1000, limite - Date.now()));
      if ('html' in r) return { url: url.toString(), html: r.html };
      const sigue = direccionWeb(new URL(r.redirige, url).toString());
      if (!sigue) throw new PaginaIlegible('La página redirige a una dirección que no se puede visitar');
      url = sigue;
    }
    throw new PaginaIlegible('La página redirige demasiadas veces');
  }
}

const dominio = (url: URL) => url.hostname.replace(/^www\./, '');

export interface Sitio {
  texto: string;
  paginas: PaginaLeida[];
}

/**
 * Lee las direcciones dadas. Con `todo`, además sigue los enlaces del mismo dominio desde la primera, hasta 30 páginas.
 * Las líneas que se repiten de una página a otra (menús, pie) se guardan una sola vez, y el espacio se reparte entre todas.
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
      const lineas = leida.lineas.filter((l) => !repetidas.has(l));
      for (const l of lineas) repetidas.add(l);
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
    const entero = `[${titulo || new URL(pagina.url).pathname}] ${pagina.url}\n${lineas.join('\n')}\n\n`;
    // Lo que no use una página corta queda para las siguientes.
    const parte = Math.floor(libre / (leidas.length - i));
    const cabe = entero.length <= parte ? entero : `${entero.slice(0, Math.max(0, parte - MARCA_RECORTADO.length - 2))}${MARCA_RECORTADO}\n\n`;
    if (cabe !== entero) pagina.estado = 'CUT';
    texto += cabe;
    libre -= cabe.length;
  });
  return { texto: texto.trim(), paginas };
}
