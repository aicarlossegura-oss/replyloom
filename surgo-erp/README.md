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

La primera interfaz navegable está en `index.html`. Es un prototipo visual funcional para revisar la arquitectura y navegación. Los indicadores aparecen vacíos deliberadamente: todavía no existe backend, base de datos ni lógica transaccional conectada. No usar para registrar operaciones reales.

## Próximas etapas

1. Definir e implementar modelo de datos multiempresa y autenticación.
2. Construir CRUD de colaboradores y estructura organizacional.
3. Construir contabilidad operativa y catálogo de cuentas.
4. Construir tesorería, caja, bancos y presupuestos.
5. Integrar dashboard con datos reales, reportes, roles y auditoría.
6. Pruebas automatizadas y despliegue cuando se decida el entorno.

La aplicación se mantiene separada del producto de WhatsApp/Marcela.