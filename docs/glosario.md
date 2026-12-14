# Glosario: términos de dominio y nombres en código

La interfaz y la documentación usan los términos en español; el código y la base de datos usan
el nombre en inglés de la segunda columna (ADR-007).

| Término en la interfaz | Nombre en código | Significado |
|---|---|---|
| Organización | `organization` | Cliente aislado dentro del SaaS (inquilino). |
| Usuario | `user` | Persona con cuenta. |
| Membresía | `membership` | Pertenencia de un usuario a una organización, con sus roles. |
| Rol | `role` | Conjunto de permisos. |
| Permiso | `permission` | Acción autorizada, con formato `recurso.acción`. |
| Planta | `site` | Instalación industrial (por ejemplo, una refinería). |
| Unidad | `unit` | Unidad de proceso dentro de una planta. |
| Equipo | `equipment` | Activo físico identificado por su TAG. |
| TAG | `tag` | Código del equipo en planta (por ejemplo, V-1201). |
| Parada | `turnaround` | Evento de mantenimiento mayor (STO) o proyecto de mantenimiento. |
| Fase | `phase` | Etapa del evento, configurable por organización. |
| Hito | `milestone` | Punto de control con fecha objetivo, a menudo en T-semanas. |
| Línea base | `baseline` | Versión aprobada del programa contra la que se mide el avance. |
| Solicitud de cambio | `change_request` | Propuesta para modificar la línea base. |
| Paquete de trabajo | `work_package` | Agrupación del alcance. |
| Orden de trabajo | `work_order` | Unidad de trabajo ejecutable. |
| Disciplina | `discipline` | Especialidad (mecánica, eléctrica, instrumentación…). |
| Contratista | `contractor` | Empresa que ejecuta trabajo. |
| Frente de trabajo | `work_front` | Zona o agrupación operativa durante la ejecución. |
| EDT o WBS | `wbs_node` | Nodo de la estructura de desglose del trabajo. |
| Actividad | `activity` | Tarea programada con duración y dependencias. |
| Dependencia | `dependency` | Relación entre actividades. |
| Calendario | `calendar` | Días y horas laborables. |
| Reporte de avance | `progress_report` | Avance registrado por turno. |
| Riesgo | `risk` | Riesgo identificado del evento. |
| Lección aprendida | `lesson_learned` | Aprendizaje registrado para eventos futuros. |
| Compromiso | `commitment` | Tarea acordada con responsable y fecha. |
| Documento o evidencia | `document` | Archivo adjunto con control de acceso. |
| Bitácora de auditoría | `audit_event` | Registro inalterable de cambios. |
| H0 | `h0_at` | Hora cero del evento. |
| Riel H | `HRail` (componente) | Banda de tiempo del evento en la interfaz (§14.7 del plan). |
