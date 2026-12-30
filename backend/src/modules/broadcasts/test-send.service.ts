import { HttpException, HttpStatus, Inject, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { TenantContext } from '../../common/context/tenant-context.js';
import type { WindowStore } from '../public-api/rate-limiter.js';
import { AuditService } from '../audit/audit.service.js';
import { IdentityService } from '../identity/identity.service.js';
import { normalizePhone } from '../identity/phone.js';
import { InboxService } from '../inbox/inbox.service.js';
import type { TestInput } from './definition.schema.js';
import { failureLabel } from './failure-reason.js';
import { IMPORT_RATE_STORE } from './import-rate.js';

/** Cuántas pruebas puede mandar una cuenta por hora: cada una cuesta lo mismo que un mensaje de verdad. */
export const TESTS_PER_HOUR = 10;

/** Manda la plantilla a UN número para verla antes de la difusión. No crea difusión, contacto ni chat. */
@Injectable()
export class BroadcastTestService {
  constructor(
    private readonly inbox: InboxService,
    private readonly identity: IdentityService,
    private readonly audit: AuditService,
    @Inject(IMPORT_RATE_STORE) private readonly store: WindowStore,
  ) {}

  async send(input: TestInput): Promise<{ sent: true }> {
    const { accountId } = TenantContext.current();
    const phone = normalizePhone(input.phone);
    if (!phone) throw new UnprocessableEntityException({ message: 'Ese número no se entiende. Escríbelo con el código del país, por ejemplo +57 300 123 4567', code: 'PHONE_INVALID' });
    if (await this.identity.phoneOptedOut(accountId, phone)) throw new UnprocessableEntityException({ message: 'Ese número se dio de baja o está bloqueado', code: 'PHONE_OPTED_OUT' });
    // Sin contador no se manda: es un envío que cuesta dinero.
    const taken = await this.store.take(`redzy:ratelimit:broadcast-test:${accountId}`, TESTS_PER_HOUR, 3_600_000).catch(() => null);
    if (!taken) throw new HttpException({ message: 'No se puede enviar la prueba en este momento', code: 'TEST_UNAVAILABLE' }, HttpStatus.SERVICE_UNAVAILABLE);
    if (!taken.allowed) throw new HttpException({ message: 'Ya enviaste muchas pruebas en la última hora', code: 'TEST_RATE_LIMITED' }, HttpStatus.TOO_MANY_REQUESTS);

    // En la prueba no hay contacto: los datos salen con su texto fijo o de reserva.
    const values = Object.fromEntries(Object.entries(input.variables).map(([key, source]) => [key, source.kind === 'TEXT' ? source.text : source.fallback]));
    const media = input.mediaFileId ? await this.inbox.uploadBroadcastMedia(accountId, input.channelId, input.mediaFileId) : undefined;
    const result = await this.inbox.sendTemplateTest(accountId, { channelId: input.channelId, phone, template: input.template, values, ...(media ? { media } : {}) });
    if (!result.ok) throw new UnprocessableEntityException({ message: result.errorCode !== undefined ? failureLabel(result.errorCode, null) : result.reason, code: 'TEST_FAILED' });
    // Sin el número: solo qué plantilla y desde qué canal.
    await this.audit.log('broadcast.test', 'ChannelConnection', input.channelId, { templateName: input.template.name, templateLanguage: input.template.language });
    return { sent: true };
  }
}
