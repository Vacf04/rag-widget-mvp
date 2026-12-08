import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '../../infra/database/database.module.js';
import {
  allowedOrigins,
  conversations,
  messages,
  tenants,
} from '../../infra/database/schema.js';
import { VectorSearchService } from '../rag/vector-search.service.js';
import { normalizeAllowedOrigin } from '../tenants/utils/origin-validator.js';
import type { SendWidgetMessageDto } from './dto/send-widget-message.dto.js';
import type {
  PersistedAssistantMessage,
  PersistMessagePairInput,
  PreparedWidgetReply,
  WidgetConfigPublicView,
  WidgetHistoryView,
} from './interfaces/chat.interface.js';
import {
  buildRagSystemPrompt,
  NO_CONTEXT_FALLBACK_MESSAGE,
} from './utils/rag-prompt.js';

const MAX_LLM_HISTORY_MESSAGES = 6;
const MAX_PUBLIC_KEY_LENGTH = 128;

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly vectorSearchService: VectorSearchService,
  ) {}

  async getPublicWidgetConfig(
    publicKey: string,
  ): Promise<WidgetConfigPublicView> {
    const tenant = await this.resolveTenantByPublicKey(publicKey);
    const originRows = await this.db
      .select({ origin: allowedOrigins.origin })
      .from(allowedOrigins)
      .where(eq(allowedOrigins.tenantId, tenant.id))
      .orderBy(asc(allowedOrigins.origin));

    return {
      tenantName: tenant.name,
      allowedOrigins: originRows.map((row) => row.origin),
    };
  }

  async getVisitorHistory(
    publicKey: string,
    origin: string | undefined,
    visitorId: string,
  ): Promise<WidgetHistoryView> {
    const tenant = await this.resolveTenantByPublicKey(publicKey);
    await this.assertOriginAllowed(tenant.id, origin);

    const [conversation] = await this.db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.tenantId, tenant.id),
          eq(conversations.visitorId, visitorId),
        ),
      )
      .limit(1);

    if (!conversation) {
      return {
        conversationId: null,
        tenantName: tenant.name,
        messages: [],
      };
    }

    const rows = await this.db
      .select({
        id: messages.id,
        role: messages.role,
        content: messages.content,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversation.id),
          eq(messages.tenantId, tenant.id),
        ),
      )
      .orderBy(asc(messages.createdAt), asc(messages.id));

    return {
      conversationId: conversation.id,
      tenantName: tenant.name,
      messages: rows,
    };
  }

  async prepareWidgetReply(
    publicKey: string,
    origin: string | undefined,
    dto: SendWidgetMessageDto,
  ): Promise<PreparedWidgetReply> {
    const tenant = await this.resolveTenantByPublicKey(publicKey);
    await this.assertOriginAllowed(tenant.id, origin);

    const conversationId = await this.findOrCreateConversation(
      tenant.id,
      dto.visitorId,
    );

    const chunks = await this.vectorSearchService.search(
      tenant.id,
      dto.message,
    );

    if (chunks.length === 0) {
      return {
        mode: 'fallback',
        tenantId: tenant.id,
        conversationId,
        userMessage: dto.message,
        fallbackContent: NO_CONTEXT_FALLBACK_MESSAGE,
      };
    }

    const recentMessages = await this.db
      .select({
        role: messages.role,
        content: messages.content,
      })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messages.tenantId, tenant.id),
        ),
      )
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(MAX_LLM_HISTORY_MESSAGES);

    return {
      mode: 'llm',
      tenantId: tenant.id,
      conversationId,
      userMessage: dto.message,
      systemPrompt: buildRagSystemPrompt(chunks),
      history: [...recentMessages].reverse(),
    };
  }

  async persistMessagePair(
    input: PersistMessagePairInput,
  ): Promise<PersistedAssistantMessage> {
    const userCreatedAt = new Date();
    const assistantCreatedAt = new Date(userCreatedAt.getTime() + 1);

    return this.db.transaction(async (tx) => {
      await tx.insert(messages).values({
        tenantId: input.tenantId,
        conversationId: input.conversationId,
        role: 'user',
        content: input.userContent,
        createdAt: userCreatedAt,
      });

      const [assistantMessage] = await tx
        .insert(messages)
        .values({
          tenantId: input.tenantId,
          conversationId: input.conversationId,
          role: 'assistant',
          content: input.assistantContent,
          createdAt: assistantCreatedAt,
        })
        .returning({
          id: messages.id,
          content: messages.content,
        });

      await tx
        .update(conversations)
        .set({ updatedAt: assistantCreatedAt })
        .where(
          and(
            eq(conversations.id, input.conversationId),
            eq(conversations.tenantId, input.tenantId),
          ),
        );

      return {
        conversationId: input.conversationId,
        messageId: assistantMessage.id,
        content: assistantMessage.content,
      };
    });
  }

  private async resolveTenantByPublicKey(
    rawPublicKey: string,
  ): Promise<{ id: string; name: string }> {
    const publicKey = rawPublicKey.trim();
    if (publicKey.length === 0 || publicKey.length > MAX_PUBLIC_KEY_LENGTH) {
      throw new NotFoundException('Widget não encontrado.');
    }

    const [tenant] = await this.db
      .select({
        id: tenants.id,
        name: tenants.name,
      })
      .from(tenants)
      .where(eq(tenants.publicKey, publicKey))
      .limit(1);

    if (!tenant) {
      throw new NotFoundException('Widget não encontrado.');
    }

    return tenant;
  }

  private async assertOriginAllowed(
    tenantId: string,
    rawOrigin: string | undefined,
  ): Promise<void> {
    const normalized = rawOrigin ? normalizeAllowedOrigin(rawOrigin) : null;
    if (!normalized) {
      this.logger.warn(
        `Rejected widget request for tenant=${tenantId}: missing or invalid Origin header`,
      );
      throw new ForbiddenException(
        'Este site não está autorizado a usar este chat.',
      );
    }

    const allowed = await this.db
      .select({ origin: allowedOrigins.origin })
      .from(allowedOrigins)
      .where(
        and(
          eq(allowedOrigins.tenantId, tenantId),
          eq(allowedOrigins.origin, normalized),
        ),
      )
      .limit(1);

    if (!allowed.some((row) => row.origin === normalized)) {
      this.logger.warn(
        `Rejected widget request for tenant=${tenantId}: unlisted Origin=${normalized}`,
      );
      throw new ForbiddenException(
        'Este site não está autorizado a usar este chat.',
      );
    }
  }

  private async findOrCreateConversation(
    tenantId: string,
    visitorId: string,
  ): Promise<string> {
    const [inserted] = await this.db
      .insert(conversations)
      .values({
        tenantId,
        visitorId,
      })
      .onConflictDoNothing({
        target: [conversations.tenantId, conversations.visitorId],
      })
      .returning({ id: conversations.id });

    if (inserted) {
      return inserted.id;
    }

    const [existing] = await this.db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.tenantId, tenantId),
          eq(conversations.visitorId, visitorId),
        ),
      )
      .limit(1);

    return existing.id;
  }
}
