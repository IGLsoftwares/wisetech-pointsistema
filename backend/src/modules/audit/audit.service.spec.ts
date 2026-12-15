import { sanitizeForAudit } from './audit.service';

describe('sanitizeForAudit', () => {
  it('oculta campos sensíveis em qualquer nível', () => {
    const out = sanitizeForAudit({ name: 'A', passwordHash: 'h', nested: { credentialsEncrypted: 'c', ok: 1 } }) as Record<string, unknown>;
    expect(out).toEqual({ name: 'A', passwordHash: '[PROTEGIDO]', nested: { credentialsEncrypted: '[PROTEGIDO]', ok: 1 } });
  });

  it('serializa datas e ignora valores nulos', () => {
    expect(sanitizeForAudit(null)).toBeUndefined();
    expect(sanitizeForAudit({ d: new Date('2026-01-01T00:00:00Z') })).toEqual({ d: '2026-01-01T00:00:00.000Z' });
  });
});
