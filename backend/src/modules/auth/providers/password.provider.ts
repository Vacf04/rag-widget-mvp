import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const SALT_BYTES = 16;
const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, KEY_LENGTH, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

@Injectable()
export class PasswordProvider {
  async hash(plainPassword: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES).toString('hex');
    const derivedKey = await deriveKey(plainPassword, salt);
    return `${salt}:${derivedKey.toString('hex')}`;
  }

  async verify(plainPassword: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split(':');
    if (parts.length !== 2) {
      return false;
    }

    const [salt, keyHex] = parts;
    if (!salt || !keyHex || keyHex.length !== KEY_LENGTH * 2 || !/^[0-9a-f]+$/i.test(keyHex)) {
      return false;
    }

    const storedKey = Buffer.from(keyHex, 'hex');
    const derivedKey = await deriveKey(plainPassword, salt);

    if (storedKey.length !== derivedKey.length) {
      return false;
    }

    return timingSafeEqual(storedKey, derivedKey);
  }
}
