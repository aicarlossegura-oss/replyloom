# SURGO ERP + CRM

Aplicación independiente del CRM de WhatsApp/Marcela. Este proyecto reúne en una sola plataforma empresarial los módulos de Recursos Humanos, Contabilidad, Finanzas y un dashboard gerencial.

## Estructura funcional prevista

- **Dashboard gerencial:** indicadores consolidados de personal, ingresos, gastos, liquidez y rentabilidad.
- **Recursos Humanos:** colaboradores, expedientes, organigrama, contratos, asistencia, turnos, permisos, vacaciones, remuneraciones, planilla y desempeño.
- **Contabilidad:** comprobantes, libro diario, ingresos, egresos, cuentas por cobrar/pagar, centros de costo y cierres.
- **Finanzas:** tesorería, bancos, conciliación, flujo de caja, presupuestos, proyecciones y rentabilidad.
- **Reportes:** estado de resultados, balance, presupuesto vs. real, costos laborales y rentabilidad por unidad.
- **Administración:** empresa, usuarios, roles, permisos, aprobaciones y auditoría.

## Estado actual

- La interfaz navegable ampliada está en `index.html`, con dashboard, CRM comercial (cartera, oportunidades, embudo y seguimiento), directorio y alta/edición de colaboradores, asientos contables de demostración, movimientos de caja, reportes y exportación CSV.
- Los formularios y registros de esta versión (CRM, colaboradores, asientos y caja) se guardan únicamente en el almacenamiento local del navegador para probar los flujos. No son persistencia de servidor ni datos reales.
- Se incorporó la base de datos del ERP en `packages/db/src/schema/erp.ts` (migración `0034`) y el CRM comercial independiente en `packages/db/src/schema/erp-crm.ts` (migración `0035`).
- El modelo ERP incluye departamentos, colaboradores, contratos, asistencia, permisos/vacaciones, periodos y conceptos de planilla, plan contable, asientos y líneas contables, cuentas financieras, movimientos de caja, presupuestos y auditoría.
- El CRM comercial independiente incluye empresas/cuentas, contactos, oportunidades, etapas de venta, responsables y actividades de seguimiento.
- Todas las entidades operativas están aisladas por espacio de trabajo/empresa. Los importes se almacenan como enteros en unidades monetarias menores para evitar errores de punto flotante.
- El CRM incluido en el prototipo es un módulo comercial de demostración, independiente del CRM WhatsApp de Marcela. Todavía no hay servicios de aplicación ni conexión transaccional desde la interfaz a estas tablas. No usar para registrar operaciones reales.

## Próximas etapas

1. Implementar autenticación, permisos y contexto de empresa para el ERP.
2. Construir servicios y CRUD de colaboradores, departamentos y contratos.
3. Implementar asistencia, permisos, vacaciones y flujo de aprobaciones.
4. Construir contabilidad operativa, validación de partida doble y catálogo de cuentas.
5. Construir tesorería, caja, bancos, conciliación y presupuestos.
6. Conectar el dashboard a consultas reales y generar reportes auditables.
7. Ejecutar pruebas automatizadas y preparar despliegue cuando se decida el entorno.

La aplicación se mantiene separada del producto de WhatsApp/Marcela.