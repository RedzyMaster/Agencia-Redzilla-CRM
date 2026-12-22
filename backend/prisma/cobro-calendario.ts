/**
 * P2 · Pasa las cuentas que ya existen al cobro por calendario. Tres pasos; el primero no cambia nada.
 *
 *   pnpm cobro:calendario                                  muestra la tabla y da un código
 *   pnpm cobro:calendario --aplicar --codigo=XXXXXXXXXX    aplica exactamente esa tabla
 *   pnpm cobro:calendario --revertir=<corrida>             muestra qué volvería atrás
 *   pnpm cobro:calendario --revertir=<corrida> --confirmar lo devuelve
 *
 * Reglas y guía completa: `src/modules/tenancy/paso-al-calendario.ts` y `deploy/README.md`.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { aplicarPaso, fechaEnColombia, mostrarPaso, resumenDelPaso, revertirPaso, tablaDelPaso, type BaseDelPaso } from '../src/modules/tenancy/paso-al-calendario.js';

const valorDe = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3);
const tiene = (nombre: string) => process.argv.includes(`--${nombre}`);

async function main() {
  const bruta = process.env.DATABASE_URL;
  if (!bruta) throw new Error('Falta DATABASE_URL.');
  const url = new URL(bruta);
  // Sin usuario ni clave: solo para que quien lo corre vea contra qué base va.
  console.log(`Base: ${url.protocol}//${url.host}${url.pathname}\n`);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: bruta }) });
  const db = prisma as unknown as BaseDelPaso;
  try {
    const corrida = valorDe('revertir');
    if (corrida !== undefined) {
      const confirmar = tiene('confirmar');
      const filas = await revertirPaso(db, corrida, confirmar);
      if (filas.length === 0) {
        console.log(`No hay nada que devolver de la corrida «${corrida}» (no existe o ya se devolvió).`);
        return;
      }
      for (const f of filas) {
        console.log(f.vuelve ? `  ${confirmar ? 'Devuelta' : 'Volvería'}  ${f.nombre}: del ${fechaEnColombia(f.despues)} al ${fechaEnColombia(f.antes)}${f.quedaBloqueada ? (confirmar ? '  ← QUEDÓ BLOQUEADA: esa fecha ya pasó' : '  ← QUEDARÍA BLOQUEADA: esa fecha ya pasó') : ''}` : `  No se toca  ${f.nombre}: ya no tiene la fecha de este cambio (pagó o se le movió después)`);
      }
      const n = filas.filter((f) => f.vuelve).length;
      const bloqueadas = filas.filter((f) => f.vuelve && f.quedaBloqueada).length;
      if (bloqueadas > 0) console.log(`\nOJO: ${bloqueadas} cuenta(s) ${confirmar ? "quedaron" : "quedarían"} bloqueadas, porque su fecha anterior ya pasó.`);
      console.log(confirmar ? `\nListo: ${n} cuenta(s) volvieron a su fecha anterior.` : `\nNo se cambió nada. Para devolver ${n} cuenta(s): pnpm cobro:calendario --revertir=${corrida} --confirmar`);
      return;
    }

    if (tiene('aplicar')) {
      const codigo = valorDe('codigo');
      if (!codigo) throw new Error('Falta el código de la tabla aprobada: --codigo=XXXXXXXXXX (lo da el comando sin opciones).');
      const { corrida: hecha, cambiadas } = await aplicarPaso(db, codigo);
      for (const f of cambiadas) console.log(`  ${f.nombre}: del ${fechaEnColombia(f.actual)} al ${fechaEnColombia(f.nueva)}`);
      console.log(`\nListo: ${cambiadas.length} cuenta(s) pasaron al calendario. Cada cambio quedó en la auditoría del equipo.`);
      console.log(`Corrida: ${hecha}`);
      console.log(`Para volver atrás: pnpm cobro:calendario --revertir=${hecha}`);
      return;
    }

    const { filas, codigo, cambian } = await mostrarPaso(db);
    console.log(tablaDelPaso(filas));
    console.log(`\n${filas.length} cuenta(s) en total. Fechas en hora de Colombia.`);
    for (const l of resumenDelPaso(filas)) console.log(l);
    console.log('\nNo se cambió nada.');
    if (cambian > 0) console.log(`Para aplicar exactamente esta tabla (${cambian} cuenta(s) cambian): pnpm cobro:calendario --aplicar --codigo=${codigo}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
