import { describe, expect, it } from 'vitest';
import { duracionDeAudio } from './audio-duration.js';

function paginaOgg(granulo: bigint, datos: Buffer): Buffer {
  const cab = Buffer.alloc(27);
  cab.write('OggS', 0, 'latin1');
  cab.writeBigUInt64LE(granulo, 6);
  cab[26] = 1;
  return Buffer.concat([cab, Buffer.from([datos.length]), datos]);
}

function oggOpus(muestras: bigint, preSalto = 312): Buffer {
  const head = Buffer.alloc(19);
  head.write('OpusHead', 0, 'latin1');
  head[8] = 1;
  head[9] = 1;
  head.writeUInt16LE(preSalto, 10);
  return Buffer.concat([paginaOgg(0n, head), paginaOgg(muestras, Buffer.from('datos-de-audio'))]);
}

function caja(tipo: string, contenido: Buffer): Buffer {
  const c = Buffer.alloc(8);
  c.writeUInt32BE(8 + contenido.length, 0);
  c.write(tipo, 4, 'latin1');
  return Buffer.concat([c, contenido]);
}

describe('duracionDeAudio', () => {
  it('lee la duración de una nota de voz (Ogg Opus) restando el pre-salto', () => {
    expect(duracionDeAudio(oggOpus(48000n * 32n + 312n))).toBeCloseTo(32, 3);
    expect(duracionDeAudio(oggOpus(48000n * 5n + 312n))).toBeCloseTo(5, 3);
  });

  it('lee un M4A por su caja mvhd', () => {
    const mvhd = Buffer.alloc(100);
    mvhd.writeUInt32BE(1000, 12);
    mvhd.writeUInt32BE(65_000, 16);
    const archivo = Buffer.concat([caja('ftyp', Buffer.from('M4A \0\0\0\0M4A mp42isom', 'latin1')), caja('moov', caja('mvhd', mvhd))]);
    expect(duracionDeAudio(archivo)).toBeCloseTo(65, 3);
  });

  it('lee un WAV por su tasa de bytes', () => {
    const fmt = Buffer.alloc(16);
    fmt.writeUInt32LE(16_000, 8);
    const trozo = (id: string, d: Buffer) => Buffer.concat([Buffer.from(id, 'latin1'), (() => { const n = Buffer.alloc(4); n.writeUInt32LE(d.length); return n; })(), d]);
    const wav = Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVE', 'latin1'), trozo('fmt ', fmt), trozo('data', Buffer.alloc(48_000))]);
    expect(duracionDeAudio(wav)).toBeCloseTo(3, 3);
  });

  it('estima un MP3 de velocidad constante', () => {
    const mp3 = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.alloc(16_000 * 3 - 4)]);
    expect(duracionDeAudio(mp3)).toBeCloseTo(3, 1);
  });

  it('devuelve null con formatos desconocidos o archivos rotos', () => {
    expect(duracionDeAudio(Buffer.from('esto no es un audio, solo texto'))).toBeNull();
    expect(duracionDeAudio(new Uint8Array(0))).toBeNull();
    expect(duracionDeAudio(Buffer.from('OggS-truncado'))).toBeNull();
  });
});
