import { Module } from '@nestjs/common';
import { AiModule } from '../../infra/ai/ai.module.js';
import { RagModule } from '../rag/rag.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';

@Module({
  imports: [RagModule, AiModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
