import { randomBytes, scrypt, timingSafeEqual } from 'crypto';

/**
 * パスワードのハッシュ化と照合。
 * Node 標準の scrypt を使うので追加のライブラリは要らない。
 *
 * 保存形式: scrypt$<salt(hex)>$<hash(hex)>
 */

const KEY_LENGTH = 64;
const SALT_BYTES = 16;

const scryptAsync = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, (error, derivedKey) => {
      if (error) {
        reject(error);
      } else {
        resolve(derivedKey);
      }
    });
  });

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await scryptAsync(password, salt);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split('$');

  if (scheme !== 'scrypt' || !saltHex || !hashHex) {
    return false;
  }

  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'));

  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
