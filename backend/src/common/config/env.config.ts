import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  MinLength,
  validateSync,
} from 'class-validator';

const NODE_ENVS = ['development', 'test', 'production'] as const;
export type NodeEnv = (typeof NODE_ENVS)[number];

export class EnvConfig {
  @IsIn(NODE_ENVS)
  NODE_ENV: NodeEnv = 'development';

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  PORT: number = 3001;

  @IsString()
  @IsNotEmpty({ message: 'DATABASE_URL is required' })
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty({ message: 'REDIS_HOST is required' })
  REDIS_HOST!: string;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  REDIS_PORT: number = 6379;

  @IsString()
  @MinLength(16, { message: 'JWT_SECRET must have at least 16 characters' })
  JWT_SECRET!: string;

  @IsString()
  @IsNotEmpty({ message: 'GROQ_API_KEY is required' })
  GROQ_API_KEY!: string;

  @IsString()
  @IsNotEmpty()
  GROQ_MODEL: string = 'llama-3.1-8b-instant';

  @IsString()
  @IsNotEmpty()
  UPLOAD_DIR: string = './uploads';
}

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const validated = plainToInstance(EnvConfig, config, {
    exposeDefaultValues: true,
  });

  const errors = validateSync(validated, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const formatted = errors
      .map((err) => `${err.property}: ${Object.values(err.constraints ?? {}).join(', ')}`)
      .join('; ');
    throw new Error(`Invalid environment variables: ${formatted}`);
  }

  return validated;
}
