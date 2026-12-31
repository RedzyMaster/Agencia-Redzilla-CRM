/**
 * Cuánto dura un audio, leído del propio archivo (sin programas externos). WhatsApp no avisa la duración de los audios que
 * recibes: se mide al llegar. Entiende lo que mandan los teléfonos: notas de voz (Ogg con Opus o Vorbis), audios M4A/MP4,
 * MP3 y WAV. Devuelve los segundos, o `null` si el formato no se reconoce (entonces la fila solo dice «Audio»).
 */
export function duracionDeAudio(data: Uint8Array): number | null {
  try {
    const bytes = data instanceof Buffer ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    const segundos = de(bytes);
    return segundos !== null && Number.isFinite(segundos) && segundos > 0 ? segundos : null;
  } catch {
    return null;
  }
}

function de(b: Buffer): number | null {
  if (b.length < 12) return null;
  if (b.toString('latin1', 0, 4) === 'OggS') return duracionOgg(b);
  if (b.toString('latin1', 4, 8) === 'ftyp') return duracionMp4(b);
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE') return duracionWav(b);
  if (b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return duracionMp3(b);
  return null;
}

/** Ogg: la última página dice cuántas muestras lleva el audio (posición de gránulo). Opus va siempre a 48 kHz. */
function duracionOgg(b: Buffer): number | null {
  const cabecera = b.indexOf('OpusHead');
  const vorbis = b.indexOf('\x01vorbis', 0, 'latin1');
  let ultima = b.lastIndexOf('OggS', b.length - 1, 'latin1');
  // Un «OggS» dentro de los datos no tiene la forma de una página: se retrocede hasta una que sí.
  while (ultima > 0 && (ultima + 27 > b.length || b[ultima + 4] !== 0)) ultima = b.lastIndexOf('OggS', ultima - 1, 'latin1');
  if (ultima < 0 || ultima + 14 > b.length) return null;
  const granulo = Number(b.readBigUInt64LE(ultima + 6));
  if (granulo <= 0 || granulo > Number.MAX_SAFE_INTEGER) return null;
  if (cabecera >= 0) {
    const preSalto = b.readUInt16LE(cabecera + 10);
    return Math.max(0, granulo - preSalto) / 48000;
  }
  if (vorbis >= 0) {
    const frecuencia = b.readUInt32LE(vorbis + 12);
    return frecuencia > 0 ? granulo / frecuencia : null;
  }
  return null;
}

/** MP4/M4A: la caja «mvhd» (dentro de «moov») trae la escala de tiempo y la duración. */
function duracionMp4(b: Buffer): number | null {
  const moov = buscarCaja(b, 0, b.length, 'moov');
  if (!moov) return null;
  const mvhd = buscarCaja(b, moov.inicio, moov.fin, 'mvhd');
  if (!mvhd) return null;
  const version = b[mvhd.inicio];
  const escala = version === 1 ? b.readUInt32BE(mvhd.inicio + 20) : b.readUInt32BE(mvhd.inicio + 12);
  const duracion = version === 1 ? Number(b.readBigUInt64BE(mvhd.inicio + 24)) : b.readUInt32BE(mvhd.inicio + 16);
  return escala > 0 ? duracion / escala : null;
}

function buscarCaja(b: Buffer, desde: number, hasta: number, tipo: string): { inicio: number; fin: number } | null {
  let pos = desde;
  while (pos + 8 <= hasta) {
    let tamano = b.readUInt32BE(pos);
    const nombre = b.toString('latin1', pos + 4, pos + 8);
    let cabecera = 8;
    if (tamano === 1) {
      tamano = Number(b.readBigUInt64BE(pos + 8));
      cabecera = 16;
    } else if (tamano === 0) {
      tamano = hasta - pos;
    }
    if (tamano < cabecera) return null;
    const fin = Math.min(pos + tamano, hasta);
    if (nombre === tipo) return { inicio: pos + cabecera, fin };
    pos += tamano;
  }
  return null;
}

function duracionWav(b: Buffer): number | null {
  let pos = 12;
  let bytesPorSegundo = 0;
  while (pos + 8 <= b.length) {
    const id = b.toString('latin1', pos, pos + 4);
    const tamano = b.readUInt32LE(pos + 4);
    if (id === 'fmt ') bytesPorSegundo = b.readUInt32LE(pos + 16);
    if (id === 'data') return bytesPorSegundo > 0 ? Math.min(tamano, b.length - pos - 8) / bytesPorSegundo : null;
    pos += 8 + tamano + (tamano % 2);
  }
  return null;
}

const BITRATE_MPEG1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const FRECUENCIA_MPEG1 = [44100, 48000, 32000];

/** MP3 (MPEG-1 capa III): con cabecera Xing cuenta las tramas; si no, supone velocidad constante. */
function duracionMp3(b: Buffer): number | null {
  let pos = 0;
  if (b.toString('latin1', 0, 3) === 'ID3') pos = 10 + (((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f));
  while (pos + 4 < b.length && !(b[pos] === 0xff && (b[pos + 1] & 0xe0) === 0xe0)) pos++;
  if (pos + 4 >= b.length) return null;
  const h = b.readUInt32BE(pos);
  const version = (h >> 19) & 3;
  const capa = (h >> 17) & 3;
  const bitrate = BITRATE_MPEG1_L3[(h >> 12) & 15];
  const frecuencia = FRECUENCIA_MPEG1[(h >> 10) & 3];
  if (version !== 3 || capa !== 1 || !bitrate || !frecuencia) return null;
  const mono = ((h >> 6) & 3) === 3;
  const xing = pos + 4 + (mono ? 17 : 32);
  const marca = b.toString('latin1', xing, xing + 4);
  if ((marca === 'Xing' || marca === 'Info') && (b[xing + 7] & 1)) return (b.readUInt32BE(xing + 8) * 1152) / frecuencia;
  return (b.length - pos) / ((bitrate * 1000) / 8);
}
