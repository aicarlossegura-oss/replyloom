# SURGO — Puesta en marcha en Cloudflare

Este documento prepara la instalación de la rama `surgo-adaptation`. No reemplaza la verificación en la cuenta Cloudflare de SURGO.

## Qué incluye la rama

- CRM SURGO dentro de Replyloom.
- Leads y evaluaciones en Cloudflare D1.
- Importación de Excel `.xlsx` (primera hoja) y CSV alternativo.
- Evaluación independiente por operador y domicilio.
- Catálogo y prompt comercial para el agente IA.
- Enlace `Abrir WhatsApp` en cada lead; no envía mensajes por sí solo.

## Requisitos de instalación

- Node.js 22.13 o superior.
- pnpm 11 (activar con `corepack enable`).
- Cuenta Cloudflare y acceso a Workers, D1, R2, Queues, KV, Vectorize, Workers AI y Durable Objects.
- Descargar el ZIP de la rama `surgo-adaptation` o clonar el repositorio y usar esa rama.

## Configuración inicial

Desde la raíz del repositorio:

```bash
corepack enable
pnpm install
pnpm exec wrangler login
pnpm setup
```

El setup crea o reutiliza los recursos Cloudflare y aplica las migraciones D1. La migración `0034_surgo_leads_evaluations.sql` debe aparecer aplicada antes de abrir el CRM.

## URLs y configuración privada

Editar los archivos locales generados (no los templates):

- `apps/web/wrangler.jsonc`
- `apps/worker/wrangler.jsonc`
- `apps/web/.env.production`

Configurar:
- `BETTER_AUTH_URL`: dominio público del CRM.
- `CORS_ORIGIN`: dominio público del CRM, en el Worker.
- `VITE_ENGINE_URL`: URL pública del Worker de WhatsApp, tanto en `apps/web/wrangler.jsonc` como en `.env.production`.
- Confirmar que web y worker apuntan al mismo D1.
- Confirmar que el service binding `WA_WORKER` apunta al nombre real del Worker de WhatsApp.

No subir a Git ni compartir `.dev.vars`, archivos Wrangler locales, tokens, claves, cookies, secretos ni IDs privados.

## Validación antes del despliegue

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

Si todo pasa:

```bash
pnpm deploy
```

El script aplica migraciones, compila ambos Workers y despliega primero el motor de WhatsApp y después el CRM.

## Pruebas funcionales después del despliegue

1. Abrir el dominio del CRM y crear/iniciar sesión en el espacio de trabajo SURGO.
2. Entrar a **SURGO · Operaciones**.
3. Importar un Excel `.xlsx` de prueba con columnas `TELEFONO` y `OPERADOR_PROSPECTO`. Los operadores permitidos son `CLARO`, `WIN` y `MIFIBRA`.
4. Confirmar que se guardan leads, se detectan duplicados y varias filas del mismo teléfono con domicilios diferentes crean evaluaciones separadas.
5. Abrir una evaluación y actualizar comercial, cobertura, producto e instalación.
6. Pulsar **Abrir WhatsApp** en un lead de prueba y confirmar que se abre el chat correcto. Este enlace no envía mensajes.
7. En **Integrations**, crear una sesión WhatsApp y escanear el QR desde WhatsApp > Dispositivos vinculados. Confirmar estado conectado, entrada de un mensaje de prueba y respuesta desde el inbox.
8. Probar la IA con preguntas de campaña y confirmar que no cotiza datos sin vigencia o sin evidencia.

## Advertencia importante sobre WhatsApp

El motor incluido utiliza Baileys y emula una sesión de WhatsApp Web; no es la API oficial de WhatsApp Business Platform. Meta/WhatsApp puede restringir o bloquear números que usen clientes no oficiales. Probar primero con un número de prueba, consentimiento del destinatario y sin campañas masivas. No conectar un número crítico hasta aceptar expresamente este riesgo.

## No marcar como producción hasta

- Pasar typecheck, lint, pruebas y build.
- Aplicar y verificar la migración D1.
- Confirmar que CRM y motor responden en sus dominios.
- Confirmar QR, sesión, inbox y apertura de chat.
- Verificar que el flujo IA mantiene revisión humana antes de contratación.
