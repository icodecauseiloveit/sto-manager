"""Catálogo único de permisos (docs/PLANIFICACION.md §6.4).

Formato `recurso.acción`. La API exige uno de estos valores en cada ruta bajo /api.
La web mantiene una copia en packages/shared/src/permissions.ts solo para ocultar opciones:
una prueba de la web falla si las dos listas dejan de coincidir.
"""

from enum import StrEnum


class Permission(StrEnum):
    TURNAROUND_VIEW = "turnaround.view"
    TURNAROUND_CREATE = "turnaround.create"
    TURNAROUND_EDIT = "turnaround.edit"
    TURNAROUND_APPROVE_BASELINE = "turnaround.approve_baseline"
    TURNAROUND_CLOSE = "turnaround.close"
    MILESTONE_VIEW = "milestone.view"
    MILESTONE_EDIT = "milestone.edit"
    MILESTONE_APPROVE = "milestone.approve"
    SCOPE_VIEW = "scope.view"
    SCOPE_EDIT = "scope.edit"
    SCOPE_IMPORT = "scope.import"
    ACTIVITY_VIEW = "activity.view"
    ACTIVITY_EDIT = "activity.edit"
    ACTIVITY_REPORT_PROGRESS = "activity.report_progress"
    RISK_VIEW = "risk.view"
    RISK_EDIT = "risk.edit"
    COMMITMENT_VIEW = "commitment.view"
    COMMITMENT_EDIT = "commitment.edit"
    DOCUMENT_VIEW = "document.view"
    DOCUMENT_UPLOAD = "document.upload"
    DOCUMENT_DELETE = "document.delete"
    REPORT_VIEW = "report.view"
    REPORT_EXPORT = "report.export"
    ADMIN_USERS_MANAGE = "admin.users.manage"
    ADMIN_ROLES_MANAGE = "admin.roles.manage"
    ADMIN_POLICIES_MANAGE = "admin.policies.manage"
    ADMIN_BRANDING_MANAGE = "admin.branding.manage"
    ADMIN_CATALOGS_MANAGE = "admin.catalogs.manage"
    ADMIN_APIKEYS_MANAGE = "admin.apikeys.manage"
    ADMIN_AUDIT_VIEW = "admin.audit.view"
    ADMIN_AUDIT_EXPORT = "admin.audit.export"
    ADMIN_PRIVACY_MANAGE = "admin.privacy.manage"
    PLATFORM_ORGS_MANAGE = "platform.orgs.manage"
    PLATFORM_SUPPORT_ACCESS = "platform.support_access"


def is_platform_permission(permission: Permission) -> bool:
    """Los permisos de plataforma son del personal del proveedor, nunca de una organización."""
    return permission.value.startswith("platform.")
