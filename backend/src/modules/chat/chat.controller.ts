import {
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Logger,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator.js';
import { ApiResponseUtil } from '../../common/utils/response.util.js';
import { LlmProvider } from '../../infra/ai/llm.provider.js';
import { ChatService } from './chat.service.js';
import { GetWidgetMessagesQueryDto } from './dto/get-widget-messages-query.dto.js';
import { SendWidgetMessageDto } from './dto/send-widget-message.dto.js';
import type { WidgetSseEvent } from './interfaces/chat.interface.js';

const STREAM_ERROR_MESSAGE =
  'Não foi possível gerar uma resposta no momento. Tente novamente.';

function writeSseEvent(res: Response, event: WidgetSseEvent): void {
  if (res.writableEnded || res.destroyed) {
    return;
  }
  res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

@Public()
@Throttle({ default: { ttl: 60_000, limit: 300 } })
@Controller('chat/widget')
export class ChatController {
  private readonly logger = new Logger(ChatController.name);

  constructor(
    private readonly chatService: ChatService,
    private readonly llmProvider: LlmProvider,
  ) {}

  @Get(':publicKey/config')
  async getConfig(@Param('publicKey') publicKey: string) {
    const data = await this.chatService.getPublicWidgetConfig(publicKey);
    return ApiResponseUtil.success(
      data,
      'Configuração do widget recuperada com sucesso.',
    );
  }

  @Get(':publicKey/messages')
  async getMessages(
    @Param('publicKey') publicKey: string,
    @Headers('origin') origin: string | undefined,
    @Query() query: GetWidgetMessagesQueryDto,
  ) {
    const data = await this.chatService.getVisitorHistory(
      publicKey,
      origin,
      query.visitorId,
    );
    return ApiResponseUtil.success(
      data,
      'Histórico de mensagens recuperado com sucesso.',
    );
  }

  @Post(':publicKey/messages')
  async sendMessage(
    @Param('publicKey') publicKey: string,
    @Headers('origin') origin: string | undefined,
    @Body() dto: SendWidgetMessageDto,
    @Res() res: Response,
  ): Promise<void> {
    const prepared = await this.chatService.prepareWidgetReply(
      publicKey,
      origin,
      dto,
    );

    res.status(HttpStatus.OK);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const abortController = new AbortController();
    let clientDisconnected = false;
    const onClose = () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        abortController.abort();
      }
    };
    res.on('close', onClose);

    try {
      if (prepared.mode === 'fallback') {
        writeSseEvent(res, {
          type: 'delta',
          text: prepared.fallbackContent,
        });
        const persisted = await this.chatService.persistMessagePair({
          tenantId: prepared.tenantId,
          conversationId: prepared.conversationId,
          userContent: prepared.userMessage,
          assistantContent: prepared.fallbackContent,
        });
        writeSseEvent(res, {
          type: 'done',
          conversationId: persisted.conversationId,
          messageId: persisted.messageId,
          content: persisted.content,
        });
        return;
      }

      let fullText = '';
      const textStream = this.llmProvider.streamChat({
        systemPrompt: prepared.systemPrompt,
        history: prepared.history,
        userMessage: prepared.userMessage,
        abortSignal: abortController.signal,
      });

      for await (const delta of textStream) {
        if (clientDisconnected || abortController.signal.aborted) {
          return;
        }
        if (delta.length > 0) {
          fullText += delta;
          writeSseEvent(res, { type: 'delta', text: delta });
        }
      }

      if (clientDisconnected || abortController.signal.aborted) {
        return;
      }

      if (fullText.trim().length === 0) {
        this.logger.error(
          `LLM returned empty response for tenant=${prepared.tenantId} conversation=${prepared.conversationId}`,
        );
        writeSseEvent(res, {
          type: 'error',
          message: STREAM_ERROR_MESSAGE,
        });
        return;
      }

      const persisted = await this.chatService.persistMessagePair({
        tenantId: prepared.tenantId,
        conversationId: prepared.conversationId,
        userContent: prepared.userMessage,
        assistantContent: fullText,
      });

      writeSseEvent(res, {
        type: 'done',
        conversationId: persisted.conversationId,
        messageId: persisted.messageId,
        content: persisted.content,
      });
    } catch (error: unknown) {
      if (clientDisconnected || abortController.signal.aborted) {
        return;
      }
      const message =
        error instanceof Error ? error.message : 'Unknown LLM error';
      this.logger.error(
        `LLM streaming failed for tenant=${prepared.tenantId} conversation=${prepared.conversationId}: ${message}`,
      );
      writeSseEvent(res, {
        type: 'error',
        message: STREAM_ERROR_MESSAGE,
      });
    } finally {
      res.off('close', onClose);
      if (!res.writableEnded) {
        res.end();
      }
    }
  }
}
