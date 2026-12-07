import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import {
  INVALID_ORIGIN_MESSAGE,
  MAX_ORIGIN_LENGTH,
} from '../utils/origin-validator.js';

export class CreateAllowedOriginDto {
  @IsString({ message: INVALID_ORIGIN_MESSAGE })
  @IsNotEmpty({ message: INVALID_ORIGIN_MESSAGE })
  @MaxLength(MAX_ORIGIN_LENGTH, { message: INVALID_ORIGIN_MESSAGE })
  origin: string;
}
