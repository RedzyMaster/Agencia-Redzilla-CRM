import dns from 'node:dns';
import http from 'node:http';
import type { AddressInfo, LookupFunction } from 'node:net';
import { describe, expect, it, vi } from 'vitest';
import { isPrivateAddress } from '../contacts/source-url.js';
import { leerPagina } from './web-page.js';
import { ColaDeLecturas, DescargaDePaginas, direccionWeb, leerSitio, pedir, MAX_PAGINAS, MAX_TEXTO_DEL_SITIO, PaginaIlegible } from './web-site.js';

const web = (paginas: Record<string, string | { a: string }>) => {
  const pedidas: string[] = [];
  const descarga = {
    async traer(url: URL) {
      pedidas.push(url.toString());
      let destino = url.toString();
      let p = paginas[destino];
      if (p && typeof p !== 'string') p = paginas[(destino = p.a)];
      if (typeof p !== 'string') throw new PaginaIlegible('Esa página no existe');
      return { url: destino, html: p };
    },
  } as DescargaDePaginas;
  return { descarga, pedidas };
};
const url = (s: string) => direccionWeb(s)!;

describe('leerPagina', () => {
  it('saca texto, título y enlaces, sin código ni comentarios', () => {
    const r = leerPagina('<html><head><TITLE>Precios &amp; m&aacute;s</title><style>.a{}</style></head><body><!-- <a href="/no"> --><h1>Corte</h1><script>var x="<a href=/no>"</script><table><tr><td>Barba</td><td>15.000</td></tr></table><a href="/citas?x=1&amp;y=2">Agenda</a></body></html>');
    expect(r.titulo).toBe('Precios & más');
    expect(r.lineas).toEqual(['Corte', 'Barba 15.000', 'Agenda']);
    expect(r.enlaces).toEqual(['/citas?x=1&y=2']);
  });

  it('un «<» suelto es texto y un «>» entre comillas no corta la etiqueta', () => {
    const r = leerPagina('<div class="[&>*]:p-2" x-data="{f: () => 1}">Niños < 5 años gratis</div><a title="a>b" href="/x">ver</a>');
    expect(r.lineas).toEqual(['Niños < 5 años gratis', 'ver']);
    expect(r.enlaces).toEqual(['/x']);
  });

  it.each(['<p x="', "<p x='>", 'a < ', '<p', '<!--', '<script>', '<a href="', '<a  ', '&amp', '<title>', '<div>x', '<<<<', 'a <b '])('una página hostil (%s) no frena el servidor', (pieza) => {
    const html = pieza.repeat(Math.ceil(2_000_000 / pieza.length));
    const antes = Date.now();
    leerPagina(html);
    expect(Date.now() - antes).toBeLessThan(3000);
  });
});

describe('direcciones', () => {
  it('completa https y rechaza lo que no es una página pública', () => {
    expect(direccionWeb('mitienda.co/precios#a')?.toString()).toBe('https://mitienda.co/precios');
    for (const mala of ['', 'ftp://a.co', 'file:///etc/passwd', 'https://u:p@a.co', 'https://a.co:8080', 'intranet', 'javascript:alert(1)']) expect(direccionWeb(mala), mala).toBeNull();
  });

  it.each(['127.0.0.1', '10.1.2.3', '169.254.169.254', '::1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '64:ff9b::a9fe:a9fe', '2002:7f00:1::', 'fd00::1', 'fe80::1', '::127.0.0.1'])('%s es interna', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it('las públicas siguen siendo públicas', () => {
    for (const ip of ['8.8.8.8', '2606:4700:4700::1111', '::ffff:8.8.8.8']) expect(isPrivateAddress(ip), ip).toBe(false);
  });

  it.each(['http://127.0.0.1/', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'http://localhost.localhost/', 'http://metadata.google.internal/', 'http://127.0.0.1.nip.io/'])('la descarga real no entra a %s', async (mala) => {
    await expect(new DescargaDePaginas().traer(url(mala), 3000)).rejects.toThrow(/interna|No se pudo/);
  });
});

describe('la descarga de verdad', () => {
  it('un nombre público que resuelve a una IP interna no se conecta', async () => {
    const lookup = vi.spyOn(dns, 'lookup').mockImplementation(((_h: string, _o: unknown, cb: (e: null, a: unknown) => void) => cb(null, [{ address: '127.0.0.1', family: 4 }])) as never);
    await expect(new DescargaDePaginas().traer(url('tienda-falsa.co'), 3000)).rejects.toThrow(/interna/);
    lookup.mockRestore();
  });

  it('una redirección a una dirección interna no se sigue', async () => {
    let pedidas = 0;
    class Redirige extends DescargaDePaginas {
      protected override async pedir() {
        pedidas++;
        return { redirige: 'http://169.254.169.254/latest/meta-data' };
      }
    }
    await expect(new Redirige().traer(url('a.co'))).rejects.toThrow(/interna/);
    expect(pedidas).toBe(1);
  });

  const local = ((_h: string, o: { all?: boolean }, cb: (...a: unknown[]) => void) => (o.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4))) as unknown as LookupFunction;
  const conServidor = async (responder: http.RequestListener, prueba: (u: URL) => Promise<void>) => {
    const servidor = http.createServer(responder);
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
    try {
      await prueba(new URL(`http://pagina.test:${(servidor.address() as AddressInfo).port}/`));
    } finally {
      servidor.closeAllConnections();
      servidor.close();
    }
  };

  it('un «101 Cambiando de protocolo» termina en error, no se queda colgado', async () => {
    await conServidor(
      (req) => req.socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n'),
      async (u) => await expect(pedir(u, 2000, local)).rejects.toThrow(PaginaIlegible),
    );
  });

  it('el cuerpo de una redirección que no termina se corta', async () => {
    let cerrada = false;
    await conServidor(
      (_req, res) => {
        res.writeHead(302, { location: '/otra' });
        const goteo = setInterval(() => res.write('x'.repeat(1000)), 5);
        res.on('close', () => {
          cerrada = true;
          clearInterval(goteo);
        });
      },
      async (u) => {
        expect(await pedir(u, 2000, local)).toEqual({ redirige: '/otra' });
        await vi.waitFor(() => expect(cerrada).toBe(true));
      },
    );
  });
});

describe('turnos de lectura', () => {
  it('nadie falla por esperar, una empresa lee de una en una y la que acaba de leer pasa al final', async () => {
    const cola = new ColaDeLecturas(2);
    const orden: string[] = [];
    const soltar: (() => void)[] = [];
    const tarea = (cuenta: string, n: string) => cola.turno(cuenta, () => new Promise<void>((r) => { orden.push(n); soltar.push(r); }));
    const todas = [tarea('a', 'a1'), tarea('a', 'a2'), tarea('b', 'b1'), tarea('c', 'c1')];
    await vi.waitFor(() => expect(orden).toEqual(['a1', 'b1']));
    soltar[0]();
    await vi.waitFor(() => expect(orden).toEqual(['a1', 'b1', 'c1']));
    soltar[1]();
    await vi.waitFor(() => expect(orden).toEqual(['a1', 'b1', 'c1', 'a2']));
    soltar[2]();
    soltar[3]();
    await Promise.all(todas);
  });
});

describe('leerSitio', () => {
  it('dos servicios con el mismo precio conservan cada uno el suyo', async () => {
    const paginas = { 'https://a.co/corte': '<nav><p>Menú</p></nav><h2>Corte</h2><div>$25.000</div>', 'https://a.co/barba': '<nav><p>Menú</p></nav><h2>Barba</h2><div>$25.000</div>' };
    const r = await leerSitio(web(paginas).descarga, [url('a.co/corte'), url('a.co/barba')], false);
    expect(r.texto).toMatch(/Barba\n\$25\.000/);
    expect(r.texto.match(/Menú/g)).toHaveLength(1);
  });

  it('«Solo estas páginas» lee esas y ninguna otra', async () => {
    const { descarga, pedidas } = web({ 'https://a.co/uno': '<p>Uno</p><a href="/tres">x</a>', 'https://a.co/dos': '<p>Dos</p>', 'https://a.co/tres': '<p>Tres</p>' });
    const r = await leerSitio(descarga, [url('a.co/uno'), url('a.co/dos')], false);
    expect(pedidas).toEqual(['https://a.co/uno', 'https://a.co/dos']);
    expect(r.texto).toContain('Uno');
    expect(r.texto).not.toContain('Tres');
    expect(r.paginas.map((p) => p.estado)).toEqual(['READY', 'READY']);
  });

  it('«Todo el sitio» sigue solo enlaces de su dominio, no repite el menú y anota las que fallan', async () => {
    const menu = '<nav><p>Inicio | Contacto</p></nav>';
    const { descarga, pedidas } = web({
      'https://a.co/': `${menu}<a href="/precios">p</a><a href="https://otro.co/x">o</a><a href="/foto.jpg">f</a><a href="https://www.a.co/precios#b">w</a><a href="/rota">r</a><a href="/sale">s</a><a href="mailto:a@a.co">m</a>`,
      'https://a.co/precios': `${menu}<p>Corte 25000</p>`,
      'https://www.a.co/precios': `${menu}<p>Corte 25000</p>`,
      'https://a.co/sale': { a: 'https://otro.co/y' },
      'https://otro.co/y': '<p>Ajeno</p>',
    });
    const r = await leerSitio(descarga, [url('a.co')], true);
    expect(pedidas.some((p) => p.includes('otro.co') || p.endsWith('.jpg'))).toBe(false);
    expect(r.texto.match(/Inicio \| Contacto/g)).toHaveLength(1);
    expect(r.texto).toContain('Corte 25000');
    expect(r.texto).not.toContain('Ajeno');
    expect(r.paginas.find((p) => p.url === 'https://a.co/rota')).toMatchObject({ estado: 'FAILED', motivo: 'Esa página no existe' });
  });

  it('para en 30 páginas, reparte el espacio y dice cuáles entraron en parte', async () => {
    const paginas = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`https://a.co/${i || ''}`, `<p>${`dato${i} `.repeat(500)}</p>${Array.from({ length: 60 }, (_, j) => `<a href="/${j + 1}">.</a>`).join('')}`]));
    const r = await leerSitio(web(paginas).descarga, [url('a.co')], true);
    expect(r.paginas).toHaveLength(MAX_PAGINAS);
    expect(r.texto.length).toBeLessThanOrEqual(MAX_TEXTO_DEL_SITIO);
    expect(r.paginas.every((p) => p.estado === 'CUT')).toBe(true);
    expect(r.texto).toContain('dato29');
  });

  it('si la dirección lleva a otro sitio, lo dice', async () => {
    const r = await leerSitio(web({ 'https://a.co/': { a: 'https://b.co/' }, 'https://b.co/': '<p>B</p>' }).descarga, [url('a.co')], true);
    expect(r).toMatchObject({ texto: '', paginas: [{ estado: 'FAILED', motivo: expect.stringContaining('b.co') }] });
  });
});

describe('lo repetido entre páginas', () => {
  it('el pie de una ficha no es el pie de la página', () => {
    const r = leerPagina('<article><h2>Corte</h2><footer>$25.000</footer></article><footer>Calle 1</footer>');
    expect([...r.marco]).toEqual(['Calle 1']);
  });
});
