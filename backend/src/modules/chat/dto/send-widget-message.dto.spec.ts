import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SendWidgetMessageDto } from './send-widget-message.dto.js';

describe('SendWidgetMessageDto', () => {
  it('trims valid visitorId and message and passes validation', async () => {
    const dto = plainToInstance(SendWidgetMessageDto, {
      visitorId: '  visitor-123  ',
      message: '  Qual é o horário de atendimento?  ',
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
    expect(dto.visitorId).toBe('visitor-123');
    expect(dto.message).toBe('Qual é o horário de atendimento?');
  });

  it('rejects whitespace-only visitorId and message after trimming', async () => {
    const dto = plainToInstance(SendWidgetMessageDto, {
      visitorId: '   ',
      message: ' \n\t ',
    });

    const errors = await validate(dto);
    const properties = errors.map((error) => error.property).sort();

    expect(properties).toEqual(['message', 'visitorId']);
  });

  it('rejects visitorId longer than 128 characters', async () => {
    const dto = plainToInstance(SendWidgetMessageDto, {
      visitorId: 'v'.repeat(129),
      message: 'Olá',
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('visitorId');
    expect(errors[0].constraints?.maxLength).toBeDefined();
  });

  it('rejects message longer than 2000 characters', async () => {
    const dto = plainToInstance(SendWidgetMessageDto, {
      visitorId: 'visitor-123',
      message: 'a'.repeat(2001),
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('message');
    expect(errors[0].constraints?.maxLength).toBeDefined();
  });

  it('accepts boundary lengths of 128 for visitorId and 2000 for message', async () => {
    const dto = plainToInstance(SendWidgetMessageDto, {
      visitorId: 'v'.repeat(128),
      message: 'a'.repeat(2000),
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });
});
