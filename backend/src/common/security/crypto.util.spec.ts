import { decryptSecret, encryptSecret, generateToken, safeEqual, sha256 } from './crypto.util';

const KEY = Buffer.alloc(32, 7).toString('base64');

describe('crypto.util', () => {
  it('gera tokens aleatórios e distintos em base64url', () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toEqual(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{60,}$/);
  });

  it('sha256 é determinístico e em hexadecimal', () => {
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('safeEqual compara em tempo constante e trata tamanhos diferentes', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('criptografa e descriptografa segredos com AES-256-GCM', () => {
    const enc = encryptSecret('senha-do-equipamento', KEY);
    expect(enc.startsWith('v1:')).toBe(true);
    expect(enc).not.toContain('senha-do-equipamento');
    expect(encryptSecret('senha-do-equipamento', KEY)).not.toEqual(enc); // IV aleatório
    expect(decryptSecret(enc, KEY)).toBe('senha-do-equipamento');
  });

  it('rejeita segredo adulterado (integridade GCM)', () => {
    const enc = encryptSecret('x', KEY).split(':');
    enc[3] = Buffer.from('y').toString('base64');
    expect(() => decryptSecret(enc.join(':'), KEY)).toThrow();
  });

  it('rejeita chave com tamanho inválido', () => {
    expect(() => encryptSecret('x', Buffer.alloc(16).toString('base64'))).toThrow();
  });
});
