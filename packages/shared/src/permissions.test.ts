import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PERMISSIONS, isPermission, isPlatformPermission } from './permissions.ts';

describe('catálogo de permisos', () => {
  it('no tiene duplicados', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });

  it('usa el formato recurso.acción en minúsculas', () => {
    for (const permission of PERMISSIONS) {
      const [resource, ...actions] = permission.split('.');
      expect(resource).toMatch(/^[a-z]+$/);
      expect(actions.length).toBeGreaterThan(0);
      for (const action of actions) expect(action).toMatch(/^[a-z_]+$/);
    }
  });

  it('reconoce solo permisos del catálogo', () => {
    expect(isPermission('activity.edit')).toBe(true);
    expect(isPermission('activity.delete_everything')).toBe(false);
    expect(isPermission(42)).toBe(false);
  });

  it('separa los permisos de plataforma de los de organización', () => {
    expect(isPlatformPermission('platform.orgs.manage')).toBe(true);
    expect(isPlatformPermission('admin.users.manage')).toBe(false);
  });

  it('coincide con el catálogo de la API en Python', () => {
    const source = new URL(
      '../../../apps/api/src/sto_api/security/permissions.py',
      import.meta.url,
    );
    const fromPython = [
      ...readFileSync(source, 'utf8').matchAll(/^\s+[A-Z_]+ = "([a-z_.]+)"$/gm),
    ].map((match) => match[1]);
    expect([...PERMISSIONS].sort()).toEqual(fromPython.sort());
  });
});
