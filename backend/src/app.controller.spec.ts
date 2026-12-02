import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  it('should return standardized health response', () => {
    const result = appController.getHealth();

    expect(result).toEqual({
      success: true,
      status: 200,
      message: 'API operacional',
      error: null,
      data: { status: 'ok' },
      meta: null,
    });
  });
});
