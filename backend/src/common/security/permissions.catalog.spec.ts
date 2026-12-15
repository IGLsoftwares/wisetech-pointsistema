import { ALL_PERMISSIONS, DEFAULT_ROLES, PERMISSION_DESCRIPTIONS } from './permissions.catalog';

describe('catálogo de permissões', () => {
  it('toda permissão possui descrição', () => {
    for (const p of ALL_PERMISSIONS) expect(PERMISSION_DESCRIPTIONS[p]).toBeDefined();
  });

  it('ADMIN possui acesso completo', () => {
    expect(new Set(DEFAULT_ROLES.ADMIN.permissions)).toEqual(new Set(ALL_PERMISSIONS));
  });

  it('RH não gerencia usuários, equipamentos, configurações nem auditoria', () => {
    const rh = new Set(DEFAULT_ROLES.RH.permissions);
    for (const p of ['users.manage', 'users.read', 'devices.manage', 'settings.manage', 'audit.read']) expect(rh.has(p as never)).toBe(false);
    for (const p of ['employees.write', 'attendance.adjust', 'absences.review', 'reports.generate', 'imports.execute'])
      expect(rh.has(p as never)).toBe(true);
  });
});
