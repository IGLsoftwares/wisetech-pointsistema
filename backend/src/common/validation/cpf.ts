/** Validação de CPF (dígitos verificadores). Aceita com ou sem máscara. */
export function normalizeCpf(v: string): string {
  return (v ?? '').replace(/\D/g, '');
}

export function isValidCpf(v: string): boolean {
  const d = normalizeCpf(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

export function formatCpf(v: string): string {
  const d = normalizeCpf(v);
  return d.length === 11 ? d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : v;
}
