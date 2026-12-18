# SURGO — Embudo conversacional del bot comercial básico

Estado: especificación funcional para implementar en la rama `surgo-adaptation`.
Objetivo: ofrecer continuidad comercial cuando Marcela (agente generativo) esté desactivada o en validación, sin duplicar CRM, contactos, WhatsApp ni catálogo.

## 1. Principios obligatorios

- El bot se presenta con transparencia: "Soy Marcela, asistente virtual de SURGO". No finge ser una persona humana.
- Solo inicia contacto con leads que solicitaron información o autorizaron WhatsApp para esa campaña. Guardar fuente/fecha de consentimiento cuando exista.
- Respetar inmediatamente "STOP", "BAJA", "NO ME ESCRIBAN", "ELIMINAR", "CANCELAR", "NO QUIERO MENSAJES" y variantes; detener automatizaciones y marcar opt-out.
- La campaña asignada en el CRM es la fuente de verdad: WIN, MiFibra o Claro. No mezclar campañas ni cambiar de operador por una palabra aislada.
- Una pregunta por turno. Conservar respuestas anteriores y nunca repetir un dato ya entregado.
- Aceptar texto libre, números, abreviaturas, errores ortográficos y respuestas equivalentes. Las opciones numeradas son una ayuda, no una barrera.
- Cuando no se entienda, repetir una sola vez con ejemplos; después ofrecer atención humana.
- No inventar cobertura, precios, velocidades, descuentos, elegibilidad, instalación ni fecha de activación.
- La información comercial se consulta desde el catálogo versionado y sus fuentes. Si el dato está marcado parcial, histórico o pendiente, no cotizar: crear tarea de validación humana.
- No solicitar fotos de DNI, claves, OTP, tarjetas ni cuentas bancarias. Solicitar DNI solo si el proceso de evaluación del operador lo requiere, explicando finalidad y obteniendo autorización; almacenar con acceso restringido y no repetirlo en mensajes.
- Dirección exacta solo cuando sea necesaria para factibilidad/cobertura y con explicación de finalidad. Distrito/ciudad por sí solos no equivalen a cobertura confirmada.
- El cliente puede pedir asesor humano en cualquier momento.

## 2. Estados del embudo

1. `consent_check`: comprobar que el lead tiene fuente de consentimiento y campaña identificada. Sin evidencia de autorización, no iniciar broadcast ni conversación proactiva.
2. `welcome`: saludo dinámico por franja horaria y presentación como asistente virtual.
3. `service_type`: confirmar hogar/residencial (y distinguir móvil/postpago si el origen de campaña es Claro Postpago).
4. `location_scope`: Lima Metropolitana/Callao, otra provincia, o no sabe.
5. `district_or_city`: capturar distrito y, para provincia, ciudad/provincia/departamento en texto libre. No desplegar una lista inmanejable de distritos.
6. `current_provider`: operador actual (texto libre, normalizado sin perder valor original).
7. `current_spend`: gasto mensual aproximado (aceptar "120", "S/120", "120 soles", "ciento veinte", "120 lucas"; confirmar moneda si es ambiguo).
8. `needs`: una o varias necesidades: lentitud, cortes, señal Wi-Fi/cobertura dentro de casa, recibo caro, teletrabajo/estudio, streaming/juegos, mudanza, nuevo servicio, mejorar velocidad, atención/averías, otro.
9. `household_usage`: personas/dispositivos y usos; opcional si no aporta a la campaña.
10. `package_preference`: solo internet, internet + TV, internet + telefonía, dúo/trío, no sabe. No forzar paquete si la oferta no lo contempla.
11. `address_permission`: explicar que la dirección se usa para revisar factibilidad; pedir permiso antes de solicitarla.
12. `exact_address`: capturar dirección en texto libre, referencia y distrito/ciudad. Nunca declarar cobertura confirmada automáticamente.
13. `identity_permission`: solo si el operador/proceso realmente requiere DNI. Explicar finalidad concreta, solicitar autorización y capturar número por canal aprobado; no pedir foto.
14. `catalogue_match`: buscar solo en campaña etiquetada, zona, tipo de producto, modalidad alta/portabilidad y datos confirmados. Mostrar precio promocional, duración y precio regular por separado.
15. `human_handoff`: guardar resumen y respuestas, detener el bot mientras el asesor toma control, notificar "Te voy a derivar con un asesor de SURGO para validar la disponibilidad y completar la evaluación".
16. `post_handoff_assist`: si el asesor activa el bot de nuevo o consulta un plan, contestar con catálogo confirmado; no interferir con el asesor cuando el chat esté asignado en modo humano.

## 3. Mensaje inicial (plantilla)

"¡Hola, {{nombre}}! {{saludo_horario}} Soy Marcela, asistente virtual de SURGO. Nos autorizaste a contactarte por tu interés en la campaña {{campaña}}. ¿Sigues buscando una alternativa de internet para tu hogar?

1. Sí, deseo información
2. Quiero conocer los planes
3. Ya contraté / ya no necesito
4. Prefiero hablar con un asesor"

Si el nombre no existe, omitirlo. Si no existe registro verificable de consentimiento, no usar esta plantilla ni afirmar que el cliente autorizó el contacto.

## 4. Preguntas y respuestas sugeridas

### Ubicación
"¿Dónde necesitas el servicio?
1. Lima o Callao
2. Otra ciudad del Perú
3. Aún no tengo dirección"

Luego: "¿En qué distrito estás?" o "¿En qué ciudad, provincia y departamento?". Aceptar texto libre. Ejemplos de entrada: "Carabayllo", "SJL", "San Juan de Lurigancho", "Callao", "Arequipa, Arequipa", "Trujillo-La Libertad", "provincia", "fuera de Lima".

### Operador actual
"¿Con qué empresa tienes internet actualmente?"
Aceptar: Movistar/Telefónica/Movi, Claro/Cl, WIN/Win Internet, MiFibra/Mi Fibra, Entel, Bitel, Starlink, Wow, Nubyx, FiberPro y "otro". No inferir la campaña a partir de la respuesta.

### Gasto
"¿Aproximadamente cuánto pagas al mes? Puedes responder, por ejemplo, S/89, 120 soles o más de S/150."
Guardar importe numérico y texto original; no confundir velocidad (120 megas) con gasto.

### Motivo (multiselección por texto)
"¿Qué te gustaría mejorar? Puedes marcar más de una opción:
1. Internet lento
2. Se corta o falla
3. No llega bien el Wi-Fi a todos los ambientes
4. El recibo está muy caro
5. Necesito más velocidad para trabajar/estudiar
6. Streaming, videojuegos o varios dispositivos
7. Me estoy mudando / necesito una instalación nueva
8. Otro motivo"

### Tipo de servicio
"¿Qué servicio te interesa?
1. Solo internet
2. Internet + TV
3. Internet + telefonía
4. No estoy seguro; quiero que me orienten"

### Dirección y datos
"Para revisar si hay factibilidad en tu domicilio, ¿nos autorizas a utilizar tu dirección exacta únicamente para esa evaluación?"
Después de consentimiento: "Compárteme calle/avenida, número o lote, urbanización/sector y distrito. Si es edificio, incluye torre y departamento si corresponde."
DNI: pedir únicamente si la validación del operador lo exige y después de informar el motivo. No pedir imagen del documento.

## 5. Diccionario inicial de palabras clave y variantes

El motor debe normalizar mayúsculas/minúsculas, tildes, puntuación, espacios repetidos y variantes comunes; preservar el mensaje original. Usar coincidencia por frase y límites de palabra cuando corresponda, no substring indiscriminado.

### Confirmación / interés
- si, sí, s, sip, sep, claro, dale, ok, oka, okay, ya, correcto, afirmativo, me interesa, estoy interesado, quiero, info, información, informes, pásame, enviame, mándame, cotizar, cotización, precio, planes, promo, promoción, oferta, deseo saber, cuéntame, dime más.

### Negativa / baja
- no, no gracias, no me interesa, ya no, ya contraté, ya tengo, no deseo, no quiero, no contactar, no escriban, no molestar, baja, stop, salir, cancelar, eliminar, borrar mis datos, quiten mi número, no más mensajes, deja de escribirme.
- Prioridad máxima: una negativa de contacto cancela cualquier otro intent detectado en el mismo mensaje.

### Ubicación
- lima, lima metropolitana, callao, provincia, provincias, fuera de lima, interior, departamento, distrito, ciudad, localidad, cono norte, cono sur, cono este, cono oeste.
- Abreviaturas frecuentes de ejemplo: SJL, SMP, SJM, VES, VMT, ATE, SJL, S.M.P., S.M. de Porres, Los Olivos/LO, San Miguel/SM, La Perla, Carabayllo, Comas, Puente Piedra, Independencia, Rímac, Breña, Cercado, Surco, Miraflores, Chorrillos, Lurín, Pachacámac.
- No asignar ubicación por una sigla ambigua sin confirmación.

### Operadores
- Movistar, movi, mov, telefónica, claro, cl, win, win internet, mifibra, mi fibra, entel, bitel, wow, starlink, nubyx, fiberpro, otro, ninguno, nuevo, primera instalación.

### Gasto / recibo
- pago, pago mensual, mensual, recibo, factura, renta, plan, me cobran, cuesta, sale, gasto, soles, sol, lucas, S/, s/, PEN.
- Reconocer importes escritos como "120", "S/120", "120 soles", "ciento veinte", "1.2k" solo con validación contextual. No interpretar "120 megas" como gasto.

### Lentitud / calidad
- lento, lenta, lentazo, lentísimo, se arrastra, demora, baja velocidad, no carga, carga lento, lag, ping, latencia, se pega, se cuelga, se congela, buffering, buffer, se pixelea, no corre, no vuela, está muerto, pésimo, malazo, inestable, intermitente, microcortes, se cae, se va, se corta, sin internet, no navega, no conecta, desconexión.

### Wi-Fi / cobertura interior
- wifi, wi fi, wi-fi, señal, alcance, cobertura, no llega, no agarra, no capta, zonas muertas, habitación, cuarto, segundo piso, tercer piso, patio, cochera, router, módem, modem, repetidor, mesh, paredes, lejos, señal débil.

### Precio / ahorro
- caro, carísimo, subió, aumento, me aumentaron, recibo alto, mucho pago, demasiado, económico, barato, ahorrar, descuento, rebaja, promo, promoción, oferta, menor precio, pagar menos, reducir gasto.

### Uso y necesidad
- netflix, youtube, streaming, disney, prime video, max, fútbol, juegos, gaming, gamer, teletrabajo, trabajo remoto, clases, estudio, videollamadas, zoom, meet, cámaras, smart tv, varios equipos, familia, dispositivos, celulares, laptop, pc, playstation, xbox.

### Intención de compra / contratación
- instalar, instalación, contratar, alta nueva, nuevo servicio, cambiar, migrar, portabilidad (solo móvil cuando aplique), mudanza, traslado, dirección nueva, factibilidad, cobertura, disponibilidad, quiero poner, quiero adquirir, cuándo instalan.

### Solicitud humana
- asesor, asesora, persona, humano, humana, ejecutivo, ejecutiva, llamada, llámame, llamar, que me atienda alguien, hablar con alguien, representante, vendedor.

### DNI / dirección
- dni, documento, documento identidad, número de documento, dirección, domicilio, avenida, jirón, calle, pasaje, manzana, lote, departamento, interior, referencia, urbanización, asociación, asentamiento, edificio, torre.

## 6. Catálogo y respuestas de planes

La fuente de verdad inicial es `docs/CATALOGO-COMERCIAL-SURGO-PERU.md` y el catálogo versionado del motor. El bot debe consumir el catálogo estructurado mediante una herramienta/servicio común, no mantener copias de precios dentro del diccionario de palabras clave.

Campos mínimos por oferta:
- operador/campaña, zona/filial, tecnología, tipo de producto, velocidad, precio promocional, meses promocionales, precio regular posterior, adicionales y sus cargos, equipo/router, instalación/costo, permanencia, requisitos, modalidad (alta/portabilidad), vigencia desde/hasta, fuente documental, estado de validación y fecha de última confirmación.
- Estados permitidos: `verified_current`, `partial_needs_check`, `historical`, `expired`, `unavailable`.
- Solo `verified_current` puede generar cotización concreta. En otros estados, el bot registra interés y deriva para confirmar.
- No sumar adicionales ni calcular ahorro si faltan cargos o precio regular. Mostrar el total mensual completo y distinguir la etapa promocional de la regular.
- WIN: segmentar Lima/provincia y Mono/XGSPON/HB WTV/HB DGO/FONOWIN/RUC20/Gamer. No mezclar modalidades ni zonas.
- MiFibra: los precios extraídos del material de julio 2025 son históricos; exigir tarifario vigente y correspondencia exacta.
- Claro Hogar: exigir fila exacta por tecnología, velocidad y paquete; los precios aislados de la extracción no se pueden cotizar.
- Claro Postpago: tratar el tarifario Max de septiembre como pendiente de año/vigencia; no usarlo para cotizar hasta confirmar.

## 7. Resumen que se entrega al asesor

- Nombre y teléfono del contacto
- Campaña asignada y fuente de captación
- Consentimiento y fecha/fuente
- Distrito/ciudad y dirección (si autorizada)
- Operador actual y gasto mensual
- Motivos de cambio y usos
- Tipo de paquete solicitado
- Planes consultados y dudas/objeciones
- Datos pendientes de validar
- DNI solo si fue estrictamente necesario, autorizado y capturado por el flujo aprobado
- Transcripción/contexto de la conversación y estado del bot

## 8. Transferencia humana

Al alcanzar datos mínimos o si el cliente pide asesor:
"¡Gracias! Ya tengo la información inicial. Te voy a derivar con un asesor de SURGO para revisar la cobertura, validar la oferta disponible y continuar con la evaluación. 😊"

La transferencia debe:
- asignar la conversación al asesor/cola humana;
- pausar respuestas automáticas para evitar que el bot y el asesor contesten simultáneamente;
- guardar un resumen legible en el contacto/CRM;
- registrar timestamp, motivo y estado de handoff;
- permitir que el asesor reactive el bot explícitamente.

No enviar el mensaje de transferencia si la asignación no se completó. Si falla, informar que la conversación quedó pendiente de revisión y notificar al administrador.

## 9. Criterios de aceptación y pruebas

- Entiende texto libre, respuestas numeradas, tildes omitidas, abreviaturas y errores comunes.
- Reconoce "S/120", "120 soles", "pago 120" como gasto y no "120 megas".
- "No me interesa, no me escriban" activa opt-out aunque incluya "me interesa" en otra parte.
- "Tengo Movistar" registra operador sin cambiar la campaña asignada.
- "Soy de SJL" pregunta confirmación si la sigla no es inequívoca.
- No vuelve a pedir distrito, gasto, operador o dirección ya proporcionados.
- Pregunta una sola cosa por turno.
- No cotiza ofertas históricas/parciales/expiradas.
- Si el cliente pide asesor, realiza handoff y pausa el bot.
- Si el cliente no autoriza dirección/DNI, ofrece continuar con los datos mínimos posibles o derivar, sin presionar.
- No se activa en números sin consentimiento verificable.
- Las pruebas se ejecutan en preview/sandbox con números de prueba antes de activar para leads reales.

## 10. Fases de implementación

1. Crear motor de estados y normalización de mensajes; usar el CRM actual y conservar la campaña asignada.
2. Persistir respuestas estructuradas en la ficha del lead/contacto y generar resumen de handoff.
3. Conectar el catálogo estructurado y bloquear cotización según estado de validación.
4. Añadir panel de configuración/activación y pausa por conversación.
5. Pruebas unitarias, de integración y conversación; activar solo tras CI y despliegue verificados.

Este documento define el comportamiento esperado; no significa que el bot esté ya desplegado o habilitado.


## 11. Actualización operativa — evaluación temprana en paralelo

Esta sección prevalece sobre el orden secuencial de preguntas descrito anteriormente. La prioridad es iniciar evaluación de cobertura/elegibilidad al comienzo, mientras el bot continúa calificando comercialmente.

### Orden actualizado

1. Verificar campaña y consentimiento de contacto ya registrado. Si falta consentimiento verificable, no iniciar contacto proactivo.
2. Enviar bienvenida y confirmar interés.
3. En el primer turno posterior a la confirmación, explicar la finalidad de la evaluación y solicitar autorización para tratar los datos necesarios.
4. Solicitar dirección completa y, solo si el flujo específico del operador lo requiere, DNI. No solicitar DNI por defecto para todas las campañas ni antes de explicar su finalidad.
5. En cuanto se reciban datos suficientes y exista autorización, crear/actualizar el caso de evaluación y notificar al back office inmediatamente; no esperar a que termine la calificación comercial.
6. Continuar en paralelo con operador actual, gasto mensual, necesidades, cantidad de usuarios, tipo de paquete y preferencias.
7. Asociar el resultado de cobertura/score/eligibilidad al mismo lead cuando llegue. El bot no declara aprobación ni cobertura por su cuenta.
8. El asesor revisa evaluación + perfil comercial + catálogo vigente y toma el cierre. El bot puede seguir contestando preguntas de planes con información verificada, siempre que el modo humano no esté activo.

### Mensaje de solicitud temprana

"¡Perfecto! Para revisar qué opciones están disponibles en tu domicilio y qué promociones podrías solicitar, primero necesitamos iniciar una evaluación. ¿Nos autorizas a utilizar tu dirección y, si el operador lo requiere, tu número de DNI exclusivamente para esa evaluación?"

Si acepta:
- Dirección: "Compárteme la dirección donde deseas instalar el servicio con el mayor detalle posible: tipo y nombre de vía (avenida, calle, jirón o pasaje), número o lote, manzana si corresponde, urbanización/asociación/condominio, distrito, y si es edificio incluye torre, piso y departamento/interior. Añade una referencia para ubicarlo."
- DNI: solicitarlo solo cuando la campaña/proceso del operador confirme que es obligatorio, explicando qué validación realizará el operador. No pedir fotografía del DNI ni datos adicionales no requeridos.
- Si el cliente no autoriza o no desea compartir un dato, no presionar: continuar con preguntas no sensibles y ofrecer atención humana o el canal seguro aprobado para completar la evaluación.

### Enrutamiento al back office

- Disparador: dirección validada en formato mínimo y autorización registrada; DNI adjunto solo si el operador lo exige.
- Crear tarea con lead_id, campaña, fecha/hora, datos estrictamente necesarios, estado `pending_evaluation` y fuente de consentimiento.
- Evitar duplicados: una evaluación abierta por lead + campaña + dirección; actualizar la existente si el cliente corrige datos.
- Estados: `pending_data`, `ready_for_backoffice`, `submitted`, `in_review`, `approved`, `rejected`, `needs_more_info`, `expired`.
- Registrar quién envió la evaluación, fecha/hora, respuesta del back office y evidencia. No inventar score ni resultado.
- El CRM debe mostrar la evaluación como tarea independiente y permitir al asesor trabajarla mientras la conversación continúa.
- Notificar al asesor/back office sin publicar DNI o dirección completa en canales de notificación no autorizados.
- Si el sistema de envío al back office no está integrado, marcar la tarea como `ready_for_backoffice` y mostrarla en una cola visible; no decirle al cliente que ya fue enviada.

### Continuación del cuestionario durante la evaluación

Después de registrar la solicitud, el bot puede preguntar, una por una:
1. "¿Con qué operador tienes internet actualmente?"
2. "¿Cuánto pagas aproximadamente al mes?"
3. "¿Qué te gustaría mejorar: velocidad, estabilidad, alcance del Wi-Fi o precio? Puedes elegir varias."
4. "¿Cuántas personas suelen conectarse y para qué lo usan?"
5. "¿Buscas solo internet o también TV/telefonía?"

No volver a pedir información ya proporcionada. Si el cliente formula una pregunta sobre planes, responder desde catálogo y solo con datos confirmados; si la oferta está pendiente de vigencia o correspondencia, indicar que se está verificando.

### Privacidad y seguridad de la evaluación temprana

- Registrar el consentimiento específico para la evaluación, separado del consentimiento de contacto comercial.
- Informar responsable/finalidad y limitar acceso a personal autorizado; aplicar retención y eliminación conforme a la política de SURGO y normativa aplicable.
- No incluir DNI en mensajes de WhatsApp salientes, resúmenes generales, logs de aplicación ni notificaciones sin control de acceso.
- Preferir un formulario o canal seguro autenticado para el DNI cuando el operador y la operación lo permitan. Si se captura en chat, aplicar controles de acceso, cifrado y enmascaramiento en vistas y logs.
- Dirección y DNI son datos personales; la captura temprana debe ser proporcional, necesaria y autorizada.

### Pruebas adicionales

- Tras un "sí, me interesa", el bot solicita autorización de evaluación en el siguiente turno, no después de completar todo el cuestionario.
- Al recibir dirección y consentimiento, crea la tarea de evaluación y continúa con operador/gasto/necesidades sin bloquear el chat.
- No solicita DNI en campañas o procesos que no lo requieren.
- Si la dirección está incompleta, pregunta únicamente el componente faltante (por ejemplo, número, urbanización o departamento).
- Si el cliente ya proporcionó dirección o DNI en un mensaje anterior, no vuelve a solicitarlos; verifica solo si están completos y autorizados.
- Si el cliente rechaza la evaluación, continúa la conversación sin presión y no crea una tarea con datos sensibles.
- El bot no afirma "evaluación enviada" hasta que el sistema confirme el envío real al back office.

