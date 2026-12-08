import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GetWidgetMessagesQueryDto } from './get-widget-messages-query.dto.js';

describe('GetWidgetMessagesQueryDto', () => {
  it('trims valid visitorId and passes validation', async () => {
    const dto = plainToInstance(GetWidgetMessagesQueryDto, {
      visitorId: '  visitor-abc  ',
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
    expect(dto.visitorId).toBe('visitor-abc');
  });

  it('rejects missing or whitespace-only visitorId', async () => {
    const missingDto = plainToInstance(GetWidgetMessagesQueryDto, {});
    const blankDto = plainToInstance(GetWidgetMessagesQueryDto, {
      visitorId: '   ',
    });

    const missingErrors = await validate(missingDto);
    const blankErrors = await validate(blankDto);

    expect(missingErrors).toHaveLength(1);
    expect(missingErrors[0].property).toBe('visitorId');
    expect(blankErrors).toHaveLength(1);
    expect(blankErrors[0].property).toBe('visitorId');
  });

  it('rejects visitorId longer than 128 characters', async () => {
    const dto = plainToInstance(GetWidgetMessagesQueryDto, {
      visitorId: 'v'.repeat(129),
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('visitorId');
    expect(errors[0].constraints?.maxLength).toBeDefined();
  });
});
