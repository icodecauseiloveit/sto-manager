/**
 * Catálogo único de permisos (docs/PLANIFICACION.md §6.4).
 *
 * Formato `recurso.acción`. La API exige uno de estos valores en cada ruta bajo /api
 * y la web los usa solo para ocultar opciones: la autorización real ocurre en el servidor.
 */
export const PERMISSIONS = [
  'turnaround.view',
  'turnaround.create',
  'turnaround.edit',
  'turnaround.approve_baseline',
  'turnaround.close',
  'milestone.view',
  'milestone.edit',
  'milestone.approve',
  'scope.view',
  'scope.edit',
  'scope.import',
  'activity.view',
  'activity.edit',
  'activity.report_progress',
  'risk.view',
  'risk.edit',
  'commitment.view',
  'commitment.edit',
  'document.view',
  'document.upload',
  'document.delete',
  'report.view',
  'report.export',
  'admin.users.manage',
  'admin.roles.manage',
  'admin.policies.manage',
  'admin.branding.manage',
  'admin.catalogs.manage',
  'admin.apikeys.manage',
  'admin.audit.view',
  'admin.audit.export',
  'admin.privacy.manage',
  'platform.orgs.manage',
  'platform.support_access',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const PERMISSION_SET: ReadonlySet<string> = new Set(PERMISSIONS);

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && PERMISSION_SET.has(value);
}

/** Permisos de plataforma: nunca se asignan a roles de una organización cliente. */
export function isPlatformPermission(permission: Permission): boolean {
  return permission.startsWith('platform.');
}
