import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { SOPORTE_TERMINADO } from '../../modules/audit/entrada-de-operador.js';
import type { Server } from 'socket.io';

/** La persona cerró sus otras sesiones: `salvo` es la conexión de la pestaña que lo pidió. */
export const SESIONES_CERRADAS = 'auth.sesiones-cerradas';

/** Eventos que la UI escucha en tiempo real. */
export type RealtimeEvent =
  | 'message.created'
  | 'message.updated'
  | 'message.reaction'
  | 'conversation.presence'
  | 'conversation.updated'
  | 'conversation.deleted'
  | 'conversation.assigned'
  | 'opportunity.updated'
  | 'task.updated'
  | 'presence.updated'
  | 'broadcast.updated'
  | 'notification'
  /** Llamada de WhatsApp que entra: solo a las personas que deben contestarla. */
  | 'call.incoming'
  /** Cambio de una llamada (contestada, rechazada, terminada…): a toda la cuenta. */
  | 'call.updated';

@Injectable()
export class RealtimeService {
  private server?: Server;

  attach(server: Server) {
    this.server = server;
  }

  /** Lo pone el gateway: el canal de un chat, para quien solo ve algunos. */
  canalDelChat?: (accountId: string, conversationId: string) => Promise<string | null>;

  private fila: Promise<void> = Promise.resolve();

  toAccount(accountId: string, event: RealtimeEvent, data: unknown) {
    const limitados = `limitados:${accountId}`;
    this.server?.to(`account:${accountId}`).except(limitados).emit(event, data);
    // En fila: sin esto, el «entregado» de un mensaje podría llegar antes que el mensaje.
    this.fila = this.fila.then(() => this.aLimitados(accountId, limitados, event, data)).catch(() => undefined);
  }

  /** A quien tiene canales limitados, uno por uno: lo de un chat solo le llega si es de sus canales. */
  private async aLimitados(accountId: string, sala: string, event: RealtimeEvent, data: unknown) {
    const sockets = (await this.server?.in(sala).fetchSockets()) ?? [];
    if (!sockets.length) return;
    const d = (data ?? {}) as { id?: string; conversationId?: string };
    const chat = d.conversationId ?? (event.startsWith('conversation.') ? d.id : undefined);
    const canal = chat ? await this.canalDelChat?.(accountId, chat) : undefined;
    // Con un chat cuyo canal no se puede saber, no se manda.
    for (const s of sockets) if (!chat || (canal && (s.data as { canales?: string[] }).canales?.includes(canal))) s.emit(event, data);
  }

  /** Cambiaron sus canales: las pestañas abiertas los toman sin volver a entrar. */
  async ponerCanales(userId: string, accountId: string, canales: string[] | undefined) {
    for (const s of await this.socketsEnCuenta(userId, accountId)) {
      (s.data as { canales?: string[] }).canales = canales;
      if (canales) s.join(`limitados:${accountId}`);
      else s.leave(`limitados:${accountId}`);
    }
  }

  /** ¿Tiene la persona al menos una pestaña conectada ahora mismo EN ESA CUENTA? (una pestaña de otra cuenta no cuenta). */
  async estaConectado(userId: string, accountId: string): Promise<boolean> {
    return (await this.socketsEnCuenta(userId, accountId)).length > 0;
  }

  /** Avisa a la persona solo en sus pestañas de esa cuenta: lo de una cuenta nunca llega a una pestaña abierta en otra. */
  async toUserEnCuenta(userId: string, accountId: string, event: RealtimeEvent, data: unknown): Promise<void> {
    for (const s of await this.socketsEnCuenta(userId, accountId)) s.emit(event, data);
  }

  private async socketsEnCuenta(userId: string, accountId: string) {
    if (!this.server) return [];
    return (await this.server.in(`user:${userId}`).fetchSockets()).filter((s) => s.rooms.has(`account:${accountId}`));
  }

  /** X5 · El operador pulsó «Salir»: sus conexiones de soporte a esa cuenta (cualquier pestaña) se cortan en el acto. Las de sus cuentas propias no. */
  @OnEvent(SOPORTE_TERMINADO)
  async cortarSoporte({ userId, accountId }: { userId: string; accountId: string }): Promise<void> {
    for (const s of await this.socketsEnCuenta(userId, accountId)) {
      if ((s.data as { soporte?: boolean } | undefined)?.soporte) s.disconnect(true);
    }
  }

  @OnEvent(SESIONES_CERRADAS)
  cortarOtrasConexiones({ userId, salvo }: { userId: string; salvo?: string }): void {
    const suyas = this.server?.in(`user:${userId}`);
    (salvo ? suyas?.except(salvo) : suyas)?.disconnectSockets(true);
  }

  toUser(userId: string, event: RealtimeEvent, data: unknown) {
    this.server?.to(`user:${userId}`).emit(event, data);
  }
}
