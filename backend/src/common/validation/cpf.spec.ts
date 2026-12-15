import { formatCpf, isValidCpf, normalizeCpf } from './cpf';

describe('CPF', () => {
  it('valida dígitos verificadores', () => {
    expect(isValidCpf('000.000.001-91')).toBe(true);
    expect(isValidCpf('00000000191')).toBe(true);
    expect(isValidCpf('000.000.001-92')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('123')).toBe(false);
  });
  it('normaliza e formata', () => {
    expect(normalizeCpf('000.000.001-91')).toBe('00000000191');
    expect(formatCpf('00000000191')).toBe('000.000.001-91');
  });
});
