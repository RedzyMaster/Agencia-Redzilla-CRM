import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TenancyService } from '../tenancy/tenancy.service.js';
import { UsersService } from '../users/users.service.js';
import { AvisoError, SoporteWhatsAppClient } from './soporte-whatsapp.client.js';

export interface SolicitudAviso {
  accountId: string;
  /** Qué aviso es (`cobro-abierto`, `gracia`, `corte`…). Con la cuenta y el período, identifica el aviso: no se repite. */
  tipo: string;
  /** A qué período pertenece (`2027-01`). */
  periodo: string;
  /** Plantilla aprobada por Meta. */
  plantilla: string;
  idioma?: string;
  parametros?: string[];
}

export type EstadoDeAviso = 'ENVIADO' | 'FALLIDO' | 'SIN_NUMERO' | 'DUPLICADO';
const REINTENTABLES = ['SIN_NUMERO', 'FALLIDO'];

/**
 * P4 · El único camino para que Redzilla avise por WhatsApp al dueño de una cuenta, desde el número de soporte.
 * Cada aviso queda en `AvisoSoporte`; la restricción única (cuenta, tipo, período) impide enviarlo dos veces aunque lleguen dos
 * pedidos a la vez. Un aviso fallido o «sin número» se puede volver a pedir y se reintenta; uno enviado o en curso no.
 * Nunca lanza por un fallo del envío: quien lo pide (el cobro) no debe romperse porque Meta falle. Los registros y errores no
 * llevan el teléfono ni el token.
 */
@Injectable()
export class AvisosSoporteService {
  private readonly logger = new Logger(AvisosSoporteService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly cliente: SoporteWhatsAppClient,
    private readonly tenancy: TenancyService,
  ) {}

  async avisar(s: SolicitudAviso): Promise<{ estado: EstadoDeAviso }> {
    const tipo = s.tipo.trim();
    const periodo = s.periodo.trim();
    if (!s.accountId || !tipo || !periodo || !s.plantilla.trim()) throw new BadRequestException('Falta la cuenta, el tipo, el período o la plantilla del aviso.');

    const id = await this.reclamar(s.accountId, tipo, periodo, s.plantilla);
    if (!id) return { estado: 'DUPLICADO' };

    try {
      const dueno = await this.users.duenoDeCuenta(s.accountId);
      if (!dueno?.whatsapp) {
        await this.prisma.avisoSoporte.update({ where: { id }, data: { estado: 'SIN_NUMERO', error: 'Sin número: el dueño de la cuenta no ha dejado su WhatsApp.' } });
        return { estado: 'SIN_NUMERO' };
      }
      const r = await this.cliente.enviarPlantilla({ to: dueno.whatsapp, plantilla: s.plantilla, idioma: s.idioma ?? 'es', parametros: s.parametros ?? [] });
      await this.prisma.avisoSoporte.update({ where: { id }, data: { estado: 'ENVIADO', externalId: r.externalId, intentos: r.intentos, error: null, enviadoAt: new Date() } });
      return { estado: 'ENVIADO' };
    } catch (e) {
      const motivo = e instanceof AvisoError ? e.message : 'No se pudo enviar el aviso.';
      const intentos = e instanceof AvisoError ? e.intentos : 0;
      this.logger.warn(`Aviso ${tipo} ${periodo} de la cuenta ${s.accountId} no se envió: ${motivo}`);
      await this.prisma.avisoSoporte.update({ where: { id }, data: { estado: 'FALLIDO', error: motivo, intentos } }).catch(() => undefined);
      return { estado: 'FALLIDO' };
    }
  }

  /** Reclama el aviso: devuelve su id si le toca a este pedido enviarlo, o null si ya se envió o lo está enviando otro. */
  private async reclamar(accountId: string, tipo: string, periodo: string, plantilla: string): Promise<string | null> {
    try {
      const fila = await this.prisma.avisoSoporte.create({ data: { accountId, tipo, periodo, plantilla }, select: { id: true } });
      return fila.id;
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2002') throw e;
    }
    const previo = await this.prisma.avisoSoporte.findUnique({ where: { accountId_tipo_periodo: { accountId, tipo, periodo } }, select: { id: true, estado: true } });
    if (!previo || !REINTENTABLES.includes(previo.estado)) return null;
    // Solo uno gana el reintento: el cambio a PENDIENTE solo ocurre si el aviso seguía fallido o sin número.
    const gano = await this.prisma.avisoSoporte.updateMany({ where: { id: previo.id, estado: { in: REINTENTABLES } }, data: { estado: 'PENDIENTE', error: null, plantilla } });
    return gano.count === 1 ? previo.id : null;
  }

  /** Para el panel «Empresas»: los avisos que no salieron porque el dueño no tiene WhatsApp, con el nombre de la empresa. */
  async sinNumero() {
    const filas = await this.prisma.avisoSoporte.findMany({
      where: { estado: 'SIN_NUMERO' },
      select: { accountId: true, tipo: true, periodo: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    const nombres = new Map((await this.tenancy.nombresDe([...new Set(filas.map((f) => f.accountId))])).map((c) => [c.id, c.name]));
    return filas.map((f) => ({ ...f, accountName: nombres.get(f.accountId) ?? 'Empresa' }));
  }
}
