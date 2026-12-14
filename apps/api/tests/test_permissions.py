import re

from sto_api.security.permissions import Permission, is_platform_permission


def test_usa_el_formato_recurso_accion_en_minusculas() -> None:
    for permission in Permission:
        resource, *actions = permission.value.split(".")
        assert re.fullmatch(r"[a-z]+", resource)
        assert actions
        assert all(re.fullmatch(r"[a-z_]+", action) for action in actions)


def test_separa_los_permisos_de_plataforma_de_los_de_organizacion() -> None:
    assert is_platform_permission(Permission.PLATFORM_ORGS_MANAGE)
    assert not is_platform_permission(Permission.ADMIN_USERS_MANAGE)
