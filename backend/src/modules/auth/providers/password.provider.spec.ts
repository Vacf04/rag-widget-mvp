import { PasswordProvider } from './password.provider.js';

describe('PasswordProvider', () => {
  let provider: PasswordProvider;

  beforeEach(() => {
    provider = new PasswordProvider();
  });

  it('generates unique salted hashes in <saltHex>:<keyHex> format', async () => {
    const hashA = await provider.hash('Secret123!');
    const hashB = await provider.hash('Secret123!');

    expect(hashA).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
    expect(hashB).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
    expect(hashA).not.toBe(hashB);
  });

  it('verifies a matching password as true', async () => {
    const storedHash = await provider.hash('MyStrongPass99');

    await expect(provider.verify('MyStrongPass99', storedHash)).resolves.toBe(true);
  });

  it('rejects a wrong password as false', async () => {
    const storedHash = await provider.hash('MyStrongPass99');

    await expect(provider.verify('WrongPass99', storedHash)).resolves.toBe(false);
  });

  it('returns false for malformed stored hashes', async () => {
    await expect(provider.verify('Secret123!', '')).resolves.toBe(false);
    await expect(provider.verify('Secret123!', 'not-a-valid-hash')).resolves.toBe(false);
    await expect(provider.verify('Secret123!', 'salt:shorthex')).resolves.toBe(false);
    await expect(provider.verify('Secret123!', 'a:b:c')).resolves.toBe(false);
  });
});
