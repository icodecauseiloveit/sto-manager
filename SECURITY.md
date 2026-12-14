# Política de seguridad

## Cómo reportar una vulnerabilidad

No abra un issue público. Use el reporte privado de GitHub:
pestaña **Security** del repositorio → **Report a vulnerability**.

Incluya, si puede:

- Qué componente está afectado (API, web, base de datos, infraestructura).
- Pasos para reproducirlo y el impacto que observó.
- Si cree que hay datos personales expuestos.

No incluya datos reales de terceros ni credenciales en el reporte.

## Qué esperar

| Paso | Plazo objetivo |
|---|---|
| Acuse de recibo | 3 días hábiles |
| Evaluación inicial y severidad | 10 días hábiles |
| Corrección de severidad crítica o alta | 30 días |

Si la vulnerabilidad afecta datos personales, se aplica además el procedimiento de incidentes
del plan (docs/PLANIFICACION.md §9.6), incluido el reporte a la Superintendencia de Industria y
Comercio cuando corresponda.

## Versiones con soporte

El proyecto está en desarrollo (fase F0). Solo la rama `main` recibe correcciones.
