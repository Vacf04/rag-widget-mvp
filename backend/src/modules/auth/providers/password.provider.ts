import { Injectable } from '@nestjs/common';
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 10;

@Injectable()
export class PasswordProvider {
  async hash(plainPassword: string): Promise<string> {
    return bcrypt.hash(plainPassword, SALT_ROUNDS);
  }

  async verify(plainPassword: string, storedHash: string): Promise<boolean> {
    if (!storedHash) {
      return false;
    }

    return bcrypt.compare(plainPassword, storedHash);
  }
}
