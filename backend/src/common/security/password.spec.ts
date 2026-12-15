import { checkPasswordPolicy, hashPassword, needsRehash, verifyPassword } from './password';

describe('política de senha', () => {
  it('aceita senha forte', () => {
    expect(checkPasswordPolicy('WiseTech@2026').valid).toBe(true);
  });

  it.each([
    ['curta', 'Ab1!'],
    ['sem maiúscula', 'wisetech@2026'],
    ['sem minúscula', 'WISETECH@2026'],
    ['sem número', 'WiseTech@abcd'],
    ['sem símbolo', 'WiseTech2026x'],
  ])('rejeita senha %s', (_label, pwd) => {
    const r = checkPasswordPolicy(pwd);
    expect(r.valid).toBe(false);
    expect(r.errors.length).toBeGreaterThan(0);
  });

  it('rejeita senha que contém o e-mail do usuário', () => {
    expect(checkPasswordPolicy('Mariana@2026x', { email: 'mariana@x.com' }).valid).toBe(false);
  });
});

describe('hash Argon2id', () => {
  it('gera hash argon2id verificável e não reversível', async () => {
    const hash = await hashPassword('WiseTech@2026');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'WiseTech@2026')).toBe(true);
    expect(await verifyPassword(hash, 'errada@2026A')).toBe(false);
    expect(needsRehash(hash)).toBe(false);
  });

  it('retorna false para hash malformado em vez de lançar erro', async () => {
    expect(await verifyPassword('nao-e-um-hash', 'x')).toBe(false);
  });
});
