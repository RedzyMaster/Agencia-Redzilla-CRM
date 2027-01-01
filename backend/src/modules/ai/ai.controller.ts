import { ForbiddenException, BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Param, Patch, PayloadTooLargeException, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { UploadGate } from '../inbox/upload-gate.js';
import { readLimitedBody } from '../inbox/read-limited-body.js';
import { z } from 'zod';
import { Throttle } from '@nestjs/throttler';
import { AccountScoped, Permiso, PlatformAdmin } from '../../common/decorators/auth.decorators.js';
import { TenantContext } from '../../common/context/tenant-context.js';
import { AgentService } from './agent.service.js';
import { AiUsageService } from './ai-usage.service.js';
import { AiAgentsService } from './ai-agents.service.js';
import { AiAgentFilesService, MAX_BYTES_ARCHIVO, MAX_CUANDO, NO_APRENDE, NO_SE_ENVIA } from './ai-agent-files.service.js';
import { AiSuggestionsService } from './ai-suggestions.service.js';
import { AiActionsService } from './ai-actions.service.js';
import { ACCIONES, describir, type Accion } from './agent-actions.js';
import { AiProvidersService, MAX_PASOS_CADENA } from './ai-providers.service.js';
import { AiLessonsService } from './ai-lessons.service.js';
import { AiQuestionsService } from './ai-questions.service.js';
import { MAX_ANSWER_LENGTH } from './questions.js';
import { PlatformAiKeysService } from './platform-ai-keys.service.js';
import { CurrentUser, type AuthUser } from '../../common/decorators/auth.decorators.js';
import { MAX_LESSON_LENGTH } from './lessons.js';
import { CATALOG_PROVIDER_IDS } from './providers/ai-provider.js';

const catalogEnum = z.enum(CATALOG_PROVIDER_IDS);

const chainSchema = z.object({
  chain: z
    .array(
      z.object({
        id: z.string().min(1).max(60).optional(),
        provider: catalogEnum,
        model: z.string().trim().min(1).max(120),
        apiKey: z.string().trim().min(8).max(300).nullable().optional(),
      }),
    )
    // Vacía solo vale para el trabajo interno: significa «usar la cadena de atención al cliente».
    .max(MAX_PASOS_CADENA),
});

const decideSchema = z.object({ action: z.enum(['approve', 'discard', 'disable']), text: z.string().max(MAX_LESSON_LENGTH * 2).optional() });

const answerSchema = z.object({ answer: z.string().trim().min(1).max(MAX_ANSWER_LENGTH) });

const correctSchema = z.object({ feedback: z.string().trim().min(1).max(MAX_LESSON_LENGTH), asLesson: z.boolean().default(false) });

const roleQuery = z.object({ role: z.enum(['ATENCION', 'INTERNO']).default('ATENCION') });

const testSchema = z.object({ provider: catalogEnum, model: z.string().trim().min(1).max(120), apiKey: z.string().trim().min(8).max(300).optional(), stepId: z.string().max(60).optional() });

const configSchema = z
  .object({
    enabled: z.boolean(),
    autoReply: z.boolean(),
    trainingMode: z.boolean(),
    name: z.string().trim().min(1).max(40),
    instructions: z.string().max(8000),
    tone: z.string().max(300).nullable(),
    knowledgeBase: z.string().max(60_000),
    qualificationCriteria: z.array(z.object({ key: z.string().regex(/^[a-z0-9_]{2,30}$/), question: z.string().min(3).max(200) })).max(10),
    replyDelaySeconds: z.coerce.number().int().min(0).max(120),
    monthlyBudgetUsd: z.coerce.number().nonnegative().nullable(),
  })
  .partial();

const cuando = z.string().trim().max(MAX_CUANDO);
const ubicacionSchema = z.object({ name: z.string().trim().min(1).max(100), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), address: z.string().trim().max(200).optional(), whenToSend: cuando.optional() });
const edicionSchema = z.object({ name: z.string().trim().min(1).max(100).optional(), whenToSend: cuando.optional() });
const nombreAgente = z.string().trim().min(1).max(40);
/** Los mismos límites que la pantalla de siempre, más el estado y los números de prueba. */
const agentSchema = z
  .object({
    name: nombreAgente,
    state: z.enum(['OFF', 'TEST', 'REVIEW', 'ACTIVE']),
    testPhones: z.array(z.string().trim().regex(/^\+?[0-9 ()-]{7,25}$/)).max(10),
    instructions: configSchema.shape.instructions.unwrap(),
    tone: configSchema.shape.tone.unwrap(),
    knowledgeBase: configSchema.shape.knowledgeBase.unwrap(),
    qualificationCriteria: configSchema.shape.qualificationCriteria.unwrap(),
    replyDelaySeconds: configSchema.shape.replyDelaySeconds.unwrap(),
    actions: z.array(z.enum(ACCIONES)).max(ACCIONES.length),
    pauseOnHumanReply: z.boolean(),
    naturalConversation: z.boolean(),
  })
  .partial();

/** Un archivo leído llega a la prueba como una línea de texto: por eso el mensaje admite más que uno escrito. */
const previewSchema = z
  .object({
    message: z.string().min(1).max(8000).optional(),
    location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
    history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(8000) })).max(20).default([]),
  })
  .refine((b) => !!b.message !== !!b.location, { message: 'Manda un mensaje o una ubicación' });

/** El mismo tope que el lector: más grande no se le puede entregar a Gemini. */
const MAX_PRUEBA = 14 * 1024 * 1024;
/** Cada prueba retiene su turno mientras Gemini lee: con los suyos propios no frena los envíos de los chats reales. */
const pruebas = new UploadGate(2);
/** Lo que aprende un agente tiene sus propios turnos: no deja sin prueba a otras cuentas. */
const aprendizajes = new UploadGate(3);
const sitioSchema = z.object({ urls: z.array(z.string().max(500)).min(1).max(30), todo: z.boolean() });

const priceSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  inputPerMTok: z.coerce.number().nonnegative(),
  outputPerMTok: z.coerce.number().nonnegative(),
  cachedPerMTok: z.coerce.number().nonnegative().optional(),
  effectiveFrom: z.string().optional(),
});

@Controller('ai')
export class AiController {
  constructor(
    private readonly agent: AgentService,
    private readonly usage: AiUsageService,
    private readonly suggestions: AiSuggestionsService,
    private readonly actions: AiActionsService,
    private readonly providersService: AiProvidersService,
    private readonly lessons: AiLessonsService,
    private readonly questions: AiQuestionsService,
    private readonly agents: AiAgentsService,
    private readonly agentFiles: AiAgentFilesService,
  ) {}

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Get('agents/:id/files')
  listFiles(@Param('id') id: string) {
    return this.agentFiles.list(id);
  }

  /** El cuerpo es el archivo tal cual, con su `Content-Type` y su nombre, codificado, en `X-File-Name`. */
  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Post('agents/:id/files')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  uploadFile(@Param('id') id: string, @Req() req: Request, @Headers('content-type') tipo = '', @Headers('x-file-name') fileName?: string, @Query('use') use?: string) {
    const paraEnviar = use === 'SEND';
    // JSON y formularios los consume el servidor antes de llegar aquí: nunca son un archivo.
    if (!tipo || /json|urlencoded/i.test(tipo)) throw new BadRequestException(paraEnviar ? NO_SE_ENVIA : NO_APRENDE);
    if (Number(req.headers['content-length'] ?? 0) > MAX_BYTES_ARCHIVO) throw new PayloadTooLargeException('El archivo pesa demasiado: el máximo es 14 MB');
    let nombre: string | undefined;
    try {
      nombre = fileName ? decodeURIComponent(fileName) : undefined;
    } catch {
      throw new BadRequestException('El nombre del archivo no es válido');
    }
    return aprendizajes.limit(async () => {
      const archivo = { data: await readLimitedBody(req, MAX_BYTES_ARCHIVO), mimeType: tipo, fileName: nombre };
      return paraEnviar ? this.agentFiles.uploadToSend(id, archivo) : this.agentFiles.upload(id, archivo);
    });
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Post('agents/:id/files/website')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  addSite(@Param('id') id: string, @Body({ schema: sitioSchema }) body: z.infer<typeof sitioSchema>) {
    return this.agentFiles.addSite(id, body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Post('agents/:id/files/location')
  addLocation(@Param('id') id: string, @Body({ schema: ubicacionSchema }) body: z.infer<typeof ubicacionSchema>) {
    return this.agentFiles.addLocation(id, body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Patch('agents/:id/files/:fileId')
  editFile(@Param('id') id: string, @Param('fileId') fileId: string, @Body({ schema: edicionSchema }) body: z.infer<typeof edicionSchema>) {
    return this.agentFiles.edit(id, fileId, body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Post('agents/:id/files/:fileId/retry')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  retryFile(@Param('id') id: string, @Param('fileId') fileId: string) {
    return this.agentFiles.retry(id, fileId);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Delete('agents/:id/files/:fileId')
  removeFile(@Param('id') id: string, @Param('fileId') fileId: string) {
    return this.agentFiles.remove(id, fileId);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Get('agents')
  listAgents() {
    return this.agents.list();
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Post('agents')
  createAgent(@Body({ schema: z.object({ name: nombreAgente }) }) body: { name: string }) {
    return this.agents.create(body.name);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Get('agents/:id')
  getAgent(@Param('id') id: string) {
    return this.agents.get(id);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Put('agents/:id')
  updateAgent(@Param('id') id: string, @Body({ schema: agentSchema }) body: z.infer<typeof agentSchema>) {
    return this.agents.update(id, body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Put('agents/:id/channels')
  agentChannels(@Param('id') id: string, @Body({ schema: z.object({ channelIds: z.array(z.string().min(1).max(60)).max(50) }) }) body: { channelIds: string[] }) {
    return this.agents.setChannels(id, body.channelIds);
  }

  /** Chat de prueba de un agente: no le escribe a nadie ni toca fichas. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Post('agents/:id/preview')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  previewAgent(@Param('id') id: string, @Body({ schema: previewSchema }) body: z.infer<typeof previewSchema>) {
    return this.agent.preview((body.message ?? body.location)!, id, body.history);
  }

  /** Un archivo para el chat de prueba: el cuerpo es el archivo tal cual, con su `Content-Type`. No se guarda. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Post('agents/:id/preview/file')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  previewFile(@Param('id') id: string, @Req() req: Request, @Headers('content-type') tipo = 'application/octet-stream') {
    // JSON y formularios los consume el servidor antes de llegar aquí: nunca son un archivo que se lea.
    if (/json|urlencoded/i.test(tipo)) throw new BadRequestException('Ese archivo no se puede probar');
    if (Number(req.headers['content-length'] ?? 0) > MAX_PRUEBA) throw new PayloadTooLargeException('El archivo pesa demasiado: el máximo es 14 MB');
    return pruebas.limit(async () => this.agent.previewFile(id, tipo.split(';')[0].trim().toLowerCase(), await readLimitedBody(req, MAX_PRUEBA)));
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Post('agents/:id/duplicate')
  duplicateAgent(@Param('id') id: string) {
    return this.agents.duplicate(id);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Delete('agents/:id')
  removeAgent(@Param('id') id: string) {
    return this.agents.remove(id);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Get('config')
  config() {
    return this.agent.getConfig();
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Put('config')
  updateConfig(@Body({ schema: configSchema }) body: z.infer<typeof configSchema>) {
    // El presupuesto es consumo: no entra en «modificar el bot».
    if (TenantContext.current().permisos && body.monthlyBudgetUsd !== undefined) throw new ForbiddenException('El presupuesto de IA lo cambia el propietario o un administrador');
    return this.agent.updateConfig(body);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Get('providers')
  providers(@Query({ schema: roleQuery }) query: z.infer<typeof roleQuery>) {
    return this.providersService.view(query.role);
  }

  @AccountScoped('OWNER', 'ADMIN')
  @Put('providers')
  replaceProviders(@Query({ schema: roleQuery }) query: z.infer<typeof roleQuery>, @Body({ schema: chainSchema }) body: z.infer<typeof chainSchema>) {
    return this.providersService.replace(query.role, body.chain);
  }

  // Probar gasta una llamada del proveedor (a veces de la llave compartida): tope bajo por minuto.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @AccountScoped('OWNER', 'ADMIN')
  @Post('providers/test')
  @HttpCode(200)
  testProvider(@Body({ schema: testSchema }) body: z.infer<typeof testSchema>) {
    return this.providersService.test(body);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Post('preview')
  @HttpCode(200)
  preview(@Body({ schema: z.object({ message: z.string().min(1).max(2000) }) }) body: { message: string }) {
    return this.agent.preview(body.message);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Post('conversations/:id/suggest')
  @HttpCode(200)
  suggest(@Param('id') id: string) {
    return this.agent.suggest(id);
  }

  /** La propuesta de la IA que espera en este chat (la del modo entrenamiento o la del botón «Sugerir»). Vacío si no hay. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Get('conversations/:id/suggestion')
  async pendingSuggestion(@Param('id') id: string) {
    const s = await this.suggestions.pendingForCurrentUser(id);
    if (!s) return {};
    const files = (await this.suggestions.filesOf(s.accountId, s.fileIds)).map((f) => ({ id: f.id, name: f.name, kind: f.kind }));
    const actions = ((s.actions as unknown as Accion[] | null) ?? []).map((a) => describir(a, false));
    return { id: s.id, text: s.text, model: s.model, source: s.source, createdAt: s.createdAt, files, actions };
  }

  /** Los chats con una propuesta de la IA esperando (la lista de la bandeja los marca). */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Get('suggestions/pending')
  async pendingConversations() {
    return { conversationIds: await this.suggestions.pendingConversationIds() };
  }

  /** Deshacer algo que hizo Redzy en este chat. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Post('conversations/:id/actions/:messageId/undo')
  @HttpCode(200)
  undoAction(@Param('id') id: string, @Param('messageId') messageId: string) {
    return this.actions.deshacer(id, messageId);
  }

  /** Descartar la propuesta pendiente: queda «no usada». */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Delete('conversations/:id/suggestion')
  @HttpCode(204)
  async discardSuggestion(@Param('id') id: string) {
    await this.suggestions.discard(id);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Delete('conversations/:id/suggestion/files/:fileId')
  @HttpCode(204)
  async discardSuggestionFile(@Param('id') id: string, @Param('fileId') fileId: string) {
    await this.suggestions.removeFile(id, fileId);
  }

  /** «Corregir»: la persona dice qué estuvo mal y la IA rehace la propuesta pendiente (no se envía nada al cliente). */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Post('conversations/:id/correct')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(200)
  correct(@Param('id') id: string, @Body({ schema: correctSchema }) body: { feedback: string; asLesson: boolean }) {
    return this.agent.correct(id, body.feedback, body.asLesson);
  }

  /** Lecciones de la cuenta: por aprobar, activas y apagadas. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Get('lessons')
  listLessons() {
    return this.lessons.list();
  }

  /** Pide a la IA de trabajo interno que proponga lecciones con las correcciones nuevas. */
  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Post('lessons/propose')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  proposeLessons() {
    return this.lessons.propose();
  }

  /** Aprobar (con el texto editado si se quiere), descartar o desactivar una lección. */
  @AccountScoped('OWNER', 'ADMIN')
  @Permiso('bot')
  @Patch('lessons/:id')
  decideLesson(@Param('id') id: string, @Body({ schema: decideSchema }) body: { action: 'approve' | 'discard' | 'disable'; text?: string }) {
    return this.lessons.decide(id, body.action, body.text);
  }

  /** Preguntas que la IA no supo responder: pendientes y las últimas resueltas. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Get('questions')
  listQuestions() {
    return this.questions.list();
  }

  /** Escribir la respuesta: queda como lección por aprobar. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Post('questions/:id/answer')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  answerQuestion(@Param('id') id: string, @Body({ schema: answerSchema }) body: { answer: string }) {
    return this.questions.answer(id, body.answer);
  }

  /** Quitar una pregunta de la lista sin crear lección. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Post('questions/:id/discard')
  @HttpCode(200)
  discardQuestion(@Param('id') id: string) {
    return this.questions.discard(id);
  }

  /** Acierto de la IA sobre las últimas propuestas resueltas, para decidir cuándo pasar a modo activo. */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR', 'VIEWER')
  @Get('training')
  async training() {
    const accountId = TenantContext.current().accountId;
    const [stats, state, improvement] = await Promise.all([this.suggestions.stats(accountId), this.agent.trainingState(), this.lessons.improvement(accountId)]);
    return { ...stats, ...state, improvement };
  }

  /** Encender o apagar el entrenamiento: por ahora lo puede hacer cualquier cargo que atiende (no el observador). */
  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Put('training-mode')
  trainingMode(@Body({ schema: z.object({ enabled: z.boolean() }) }) body: { enabled: boolean }) {
    return this.agent.setTrainingMode(body.enabled);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER', 'ADVISOR')
  @Post('conversations/:id/summarize')
  @HttpCode(200)
  summarize(@Param('id') id: string) {
    return this.agent.summarize(id);
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Permiso('bot')
  @Get('daily-use')
  dailyUse() {
    return this.agent.dailyUse();
  }

  @AccountScoped('OWNER', 'ADMIN', 'MANAGER')
  @Get('usage')
  accountUsage(@Query('from') from?: string) {
    return this.usage.forCurrentAccount(from);
  }
}

/** Panel central: consumo de IA por empresa, modelo y conversación; tabla de precios con fecha. */
@PlatformAdmin()
@Controller('admin/ai')
export class AdminAiController {
  constructor(private readonly usage: AiUsageService) {}

  @Get('usage')
  usageReport(@Query('from') from?: string, @Query('accountId') accountId?: string) {
    return this.usage.forPlatform({ from, accountId });
  }

  @Get('prices')
  prices() {
    return this.usage.prices();
  }

  @Post('prices')
  setPrice(@Body({ schema: priceSchema }) body: z.infer<typeof priceSchema>) {
    return this.usage.setPrice(body);
  }
}

const keyBody = z.object({ key: z.string().trim().min(8).max(300) });
const modelBody = z.object({ model: z.string().trim().min(1).max(100) });
const capBody = z.object({ dailyCap: z.coerce.number().int().min(0).max(1_000_000) });

/**
 * D6 · «IA de la plataforma»: llaves de la IA de arranque, topes por plan y qué cuentas usan cada vía.
 * Solo el equipo de la plataforma; las llaves nunca salen completas.
 */
@PlatformAdmin()
@Controller('admin/ai/platform')
export class AdminPlatformAiController {
  constructor(private readonly keys: PlatformAiKeysService) {}

  @Get('keys')
  overview() {
    return this.keys.overview();
  }

  @Put('keys/:provider/:slot')
  setKey(@Param() params: Record<string, string>, @Body({ schema: keyBody }) body: z.infer<typeof keyBody>, @CurrentUser() user: AuthUser) {
    return this.keys.setKey(params.provider, params.slot, body.key, user.id);
  }

  @Delete('keys/:provider/:slot')
  removeKey(@Param() params: Record<string, string>, @CurrentUser() user: AuthUser) {
    return this.keys.removeKey(params.provider, params.slot, user.id);
  }

  @Post('keys/:provider/:slot/test')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  testKey(@Param() params: Record<string, string>, @CurrentUser() user: AuthUser) {
    return this.keys.testKey(params.provider, params.slot, user.id);
  }

  @Put('models/:provider')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  setModel(@Param('provider') provider: string, @Body({ schema: modelBody }) body: z.infer<typeof modelBody>, @CurrentUser() user: AuthUser) {
    return this.keys.setModel(provider, body.model, user.id);
  }

  @Get('plan-caps')
  planCaps() {
    return this.keys.planCaps();
  }

  @Put('plan-caps/:plan')
  setPlanCap(@Param('plan') plan: string, @Body({ schema: capBody }) body: z.infer<typeof capBody>) {
    return this.keys.setPlanCap(plan, body.dailyCap);
  }

  @Get('accounts')
  accounts() {
    return this.keys.accounts();
  }
}
