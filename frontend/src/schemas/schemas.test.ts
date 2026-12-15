import { changePasswordSchema, loginSchema, resetSchema } from './auth.schemas';
import { companySchema } from './settings.schemas';
import { createUserSchema } from './users.schemas';

describe('schemas de formulário', () => {
  it('login exige e-mail válido e senha', () => {
    expect(loginSchema.safeParse({ email: 'x', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: ' admin@wisetech.demo ', password: 'a' }).success).toBe(true);
  });

  it('redefinição exige senha forte e confirmação igual', () => {
    expect(resetSchema.safeParse({ password: 'fraca', confirm: 'fraca' }).success).toBe(false);
    const mismatch = resetSchema.safeParse({ password: 'NovaSenha#2026', confirm: 'Outra#2026xx' });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0].path).toEqual(['confirm']);
    expect(resetSchema.safeParse({ password: 'NovaSenha#2026', confirm: 'NovaSenha#2026' }).success).toBe(true);
  });

  it('troca de senha recusa nova senha igual à atual', () => {
    const r = changePasswordSchema.safeParse({ currentPassword: 'NovaSenha#2026', newPassword: 'NovaSenha#2026', confirm: 'NovaSenha#2026' });
    expect(r.success).toBe(false);
  });

  it('usuário exige perfil válido', () => {
    expect(createUserSchema.safeParse({ name: 'Fulano', email: 'f@x.com', roleCode: 'ROOT', password: 'NovaSenha#2026' }).success).toBe(false);
    expect(createUserSchema.safeParse({ name: 'Fulano', email: 'f@x.com', roleCode: 'RH', password: 'NovaSenha#2026' }).success).toBe(true);
  });

  it('empresa normaliza o CNPJ para dígitos e valida o tamanho', () => {
    const ok = companySchema.parse({ name: 'Empresa', cnpj: '00.000.000/0001-91', timezone: 'America/Manaus' });
    expect(ok.cnpj).toBe('00000000000191');
    expect(companySchema.safeParse({ name: 'Empresa', cnpj: '123', timezone: 'America/Manaus' }).success).toBe(false);
    expect(companySchema.safeParse({ name: 'Empresa', cnpj: '', timezone: 'America/Manaus' }).success).toBe(true);
  });
});
