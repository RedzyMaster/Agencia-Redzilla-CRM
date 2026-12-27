/**
 * X7 · Último recurso cuando un operador perdió el teléfono y los códigos y no hay otro operador que lo ayude.
 * Lo corre la persona responsable en el servidor:
 *
 *   pnpm operador:reiniciar-segundo-factor correo@dominio.com               muestra a quién afectaría
 *   pnpm operador:reiniciar-segundo-factor correo@dominio.com --confirmar   lo reinicia (queda en la auditoría)
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { borrarSegundoFactor } from '../src/modules/auth/reiniciar-segundo-factor.js';

async function main() {
  const bruta = process.env.DATABASE_URL;
  if (!bruta) throw new Error('Falta DATABASE_URL.');
  const url = new URL(bruta);
  console.log(`Base: ${url.protocol}//${url.host}${url.pathname}\n`);
  const correo = process.argv.slice(2).find((a) => !a.startsWith('--'))?.trim().toLowerCase();
  if (!correo) throw new Error('Escribe el correo del operador.');

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: bruta }) });
  try {
    const user = await prisma.user.findFirst({ where: { email: correo, isPlatformAdmin: true }, select: { id: true, name: true, totpActivadoAt: true } });
    if (!user) throw new Error(`No hay un operador con el correo «${correo}».`);
    console.log(`Operador: ${user.name} <${correo}> · segundo factor ${user.totpActivadoAt ? 'activado' : 'sin activar'}`);
    if (!process.argv.includes('--confirmar')) {
      console.log('\nNo se cambió nada. Para reiniciarlo, repite el comando con --confirmar.');
      return;
    }
    await borrarSegundoFactor(prisma, user.id, { actorId: null, motivo: 'Reiniciado desde el servidor' });
    console.log('\nListo. La próxima vez que entre lo activa de nuevo.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
