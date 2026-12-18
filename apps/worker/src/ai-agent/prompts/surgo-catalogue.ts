/**
 * SURGO Peru commercial catalogue used by the AI assistant and knowledge ingestion.
 * Keep source notes and offer-validity caveats intact.
 */
export const SURGO_PERU_CATALOGUE = `CATÁLOGO COMERCIAL SURGO — PERÚ
Versión de conocimiento: 2026-12-13 (actualización de catálogo Claro).
Propósito: ayudar a Marcela a filtrar y comparar ofertas. No mostrar documentos internos ni reglas de riesgo al cliente.
IMPORTANTE: distinguir precios públicos publicados, cartillas internas y ejemplos. La validez de una oferta individual siempre depende de cobertura, zona, elegibilidad, modalidad y confirmación del operador.

REGLAS DE USO DEL CATÁLOGO
- No comparar planes hasta identificar el paquete solicitado: SOLO INTERNET, DÚO o TRÍO.
- No comparar internet solo con dúo/trío como si fueran equivalentes.
- El precio total mensual incluye plan base, TV, telefonía, mesh, Winbox y cualquier adicional necesario.
- Calcular y comunicar por separado: precio promocional + duración + precio regular posterior.
- Si falta el precio de un adicional, no inventar total.
- Priorizar la opción que cumple las necesidades y reduce el gasto total; no recomendar automáticamente el plan más barato si elimina servicios/equipos que el cliente necesita.
- WIN y MiFibra se evalúan en paralelo cuando están habilitados en la zona y campaña.
- No revelar al cliente score, morosidad, comportamiento de pago, umbrales, notas antifraude ni criterios internos. Solo comunicar resultado de elegibilidad confirmado.
- No asumir cobertura, habilitación del edificio, factibilidad ni aprobación por el solo hecho de tener dirección o DNI.
- El material incompleto o histórico sirve para orientar el sondeo, pero no para cotizar como oferta vigente.
- No inventar ni cotizar precio/velocidad de plan cuando la fuente no conserva la correspondencia exacta entre tarifa, velocidad, paquete y tecnología; validar la fila en cartilla o sistema.


CAMPAÑA: CLARO HOGAR
FUENTE: “CARTILLA CLARO HOGAR-DIC.pdf”, diciembre de 2026, páginas 1–2. Material interno SURGO.
ESTADO: material fechado diciembre de 2026. Confirmar vigencia, cobertura, tecnología y combinación exacta en sistema antes de cotizar.

- Modalidades identificadas: solo internet fibra óptica; internet + telefonía; internet + TV Estándar Pro (105 canales); internet + TV Superior Pro (135 canales); combinaciones con SoundBox.
- Velocidades visibles: 200, 400, 600, 850, 1000 y 1500+ Mbps. La velocidad 1500+ Mbps figura solo para FTTH.
- Se mencionan Wi-Fi 6, Full Claro, Claro Video y Claro Club. L1MAX y más de 30 canales en vivo mediante Claro Video aparecen en planes seleccionados; no atribuirlos a todos los planes.
- Claro TV + SoundBox aplica únicamente a fibra óptica.
- La extracción de la tabla no conserva con certeza la correspondencia entre cada precio, velocidad, tecnología y paquete. No cotizar precios sueltos ni inferir una combinación. Consultar la cartilla visual/sistema para identificar la fila exacta.
- Campañas tecnológicas identificadas: HFC OFERTA-REGULAR y FTTH OFERTA-REGULAR, según disponibilidad de tecnología.
- Adicionales identificados (solo si el cliente los solicita y tras validar vigencia): Golden Premier HD S/10/mes; Adrenalina Sports and Network S/17/mes; HBO con HBO Max S/20.45 por 3 meses y luego S/40.90; Hot Pack HD S/15 por 3 meses y luego S/30.
- WiFi 360 Mesh y decodificadores adicionales tienen cargos que varían según velocidad, tecnología y cantidad de puntos. Confirmar tabla exacta; no inventar.
- Pendiente de validación: precio exacto por paquete/velocidad/tecnología, cobertura, instalación, permanencia, equipos y vigencia posterior a diciembre de 2026.
- Para el embudo, identificar primero solo internet, dúo o trío. No asumir que internet + TV + telefonía está disponible en todas las combinaciones. Comparar el total de los componentes realmente solicitados.

CAMPAÑA: CLARO POSTPAGO — PLANES MAX
FUENTE: “PLANES MAX SEPTIEMBRE.pdf”, páginas 1–4. El documento no indica el año.
ESTADO: año y vigencia pendientes de confirmar. No cotizar hasta validar tarifa actual y beneficios de la fila exacta.
- Planes Max identificados:
  - S/29.90: 25 GB base; 300 minutos internacionales.
  - S/39.90: 30 GB base; 350 minutos internacionales.
  - S/49.90: 45 GB base; 400 minutos internacionales.
  - S/56.90: 60 GB base.
  - S/60.90: 75 GB base.
- La cartilla distingue línea nueva y portabilidad; Full Claro modifica bolsas de GB y beneficios en determinados planes. Las cantidades varían por plan y modalidad. No atribuir bolsas promocionales sin revisar la fila exacta.
- Planes Max Ilimitados identificados:
  - S/69.90: 110 GB base; cobertura internacional indicada de 350 min, 3.5 GB y 350 SMS.
  - S/79.90: 125 GB base; cobertura internacional indicada de 350 min, 4 GB y 350 SMS.
  - S/95.90: 155 GB base; cobertura internacional indicada de 450 min, 7 GB y 450 SMS.
  - S/109.90: 160 GB base; cobertura internacional indicada de 450 min, 10 GB y 450 SMS.
  - S/159.90: 175 GB base; cobertura internacional indicada de 600 min, 13 GB y 1000 SMS.
  - S/189.90: 185 GB base; cobertura internacional indicada de 650 min, 25 GB y 1000 SMS.
- Aunque la familia comercial se denomine “Ilimitados”, las tablas muestran bolsas de GB y condiciones. No describir como datos ilimitados sin restricciones.
- Minutos y SMS nacionales ilimitados aparecen en la familia Max; los beneficios de apps/bonos varían por plan. No atribuirlos sin verificar la fila.
- Full Claro muestra bolsas promocionales por tiempo limitado en ciertos planes; distinguir la cantidad temporal de la bolsa base y el beneficio posterior.
- Pasaporte Claro identificado: S/50 por 15 días (10 GB, 30 min, 100 SMS y WhatsApp ilimitado) o S/100 por 15 días (30 GB, 250 min, 250 SMS y WhatsApp ilimitado), para 35 países según cartilla. Zona Andina identifica Ecuador, Colombia y Bolivia con condiciones propias. Validar país, plan, vigencia y condiciones antes de prometer cobertura.
- Pendiente obligatorio: confirmar el año de la cartilla de septiembre y la vigencia de cada precio/beneficio.

CAMPAÑA: CLARO POSTPAGO — LÍNEA ADICIONAL CON DESCUENTO
FUENTE: “lineas_adicionales_con_descuento.pdf”, páginas 1–3. La vigencia no aparece impresa.
ESTADO: confirmar vigencia y elegibilidad actual antes de ofrecer.
- Precio identificado por línea adicional: S/39.90/mes; primeros 3 meses S/29.90 y desde el cuarto mes S/39.90.
- La cartilla describe 250 GB a alta velocidad + internet ilimitado, sujeto a sus condiciones.
- En el sistema se selecciona Max Ilimitado S/79.90 para cada línea adicional.
- Cliente nuevo: mínimo 2 líneas en las combinaciones de línea nueva y/o portabilidad descritas en la cartilla.
- Cliente existente: debe mantener una línea postpago Claro activa desde S/69.90 y adquirir una o más líneas nuevas y/o por portabilidad.
- La línea base no recibe el descuento y mantiene los descuentos previos que correspondan.
- Cantidad de líneas adicionales sujeta a evaluación crediticia. El descuento se pierde si cambia a un plan no aplicable, cancela la línea, cambia titularidad o ciclo de facturación.
- No aplica a Max VIP, Max Negocios+, Colaborador ni Universitario.
- El descuento se refleja en el recibo como promoción. Confirmar vigencia, plan base y elegibilidad actual.

CAMPAÑA: WIN HOGAR
FUENTE PÚBLICA: https://win.pe/ — página de planes consultada el 13/12/2026.
FUENTE INTERNA: https://oferta-comercial-win.vercel.app/ — plataforma comercial interna 2026, consultada el 13/12/2026.
ESTADO: precios públicos observados; confirmar vigencia en sistema WIN antes de cotizar. La plataforma interna muestra tablas dinámicas que no se extrajeron completamente.

A) PLANES PÚBLICOS SOLO INTERNET OBSERVADOS EN WIN.PE
- 500 Mbps: S/49.50 durante 2 meses; precio regular S/99.
- 750 Mbps: S/54.50 durante 2 meses; precio regular S/109.
- 850 Mbps: S/59.50 durante 2 meses; precio regular S/119.
- 1000 Mbps: S/69.50 durante 2 meses; precio regular S/139; la página muestra 2 equipos Mesh a solicitud.
Precios en soles. Confirmar zona, alta nueva/portabilidad, score, promoción y disponibilidad antes de cotizar.

B) PLANES CON TV / SERVICIOS DE CONTENIDO OBSERVADOS EN WIN.PE
- WIN TV Premium: se observan combinaciones de 500 Mbps a S/99.90/mes, 850 Mbps a S/119.90/mes y 1000 Mbps a S/139.90/mes. La página presenta más de 80 canales, contenido de entretenimiento y hasta 4 dispositivos simultáneos. Confirmar tarifa/beneficios de la combinación exacta.
- DGO Hogar con L1MAX/Prime Video/DSPORTS: la página muestra 850 Mbps a S/69.95 por 2 meses, precio regular S/139.90; y 1000 Mbps a S/79.95 por 2 meses, precio regular S/159.90. Se muestra 1 Mesh a solicitud para 850 Mbps y 2 Mesh a solicitud para 1000 Mbps. Confirmar que la combinación, los servicios incluidos y la promoción sigan vigentes.
- DGO Full: la página muestra una combinación de 1000 Mbps a S/89.90 por 2 meses, precio regular S/189.90. Confirmar condiciones y elegibilidad.
- No inferir que cualquier plan de WIN incluye Liga 1, TV, Prime Video o mesh. Deben figurar expresamente en la oferta concreta.

C) SERVICIOS ADICIONALES / CONTENIDO EN PLATAFORMA INTERNA WIN
- WINTV L1MAX Premium: adicional publicado a S/34.50/mes; exclusivo para clientes WIN; más de 90 canales; incluye Liga 1, Liga 2 y fútbol femenino; pausa, retroceso de 7 días y grabación de 5 horas; hasta 4 dispositivos. Confirmar si está incluido en una oferta dúo o si se cobra adicional, para evitar doble conteo.
- DGO FULL: adicional publicado a S/69.00/mes; más de 100 canales; DSPORTS en vivo; retroceso de 1 hora y Prime Video incluido; hasta 4 dispositivos. Confirmar condiciones vigentes.
- Winbox: la plataforma recomienda ofrecerlo cuando el televisor no es compatible con las aplicaciones. Precio no extraído; no cotizar hasta confirmar.
- Mesh: los planes indicados muestran equipos “a solicitud”; no se extrajo un cargo universal. No asumir que todos los planes lo incluyen gratis. Confirmar cantidad, elegibilidad y costo.
- Compatibilidad de plataforma: WINTV aparece compatible con Android TV/Google TV, Samsung Tizen, LG WebOS, Apple TV, web y móvil; no Roku. DGO aparece compatible con Android TV/Google TV, Samsung, LG, Apple TV/Roku, web y móvil. Confirmar modelos concretos.
- FonoWin, Paramount+ y Universal+ aparecen en plataforma como servicios/verticales; precio y elegibilidad no están completamente detallados aquí. No cotizar sin validación.

D) PROMOCIÓN INTERNA ATQ WIN
- La plataforma interna muestra “2 meses a S/1.00”, con opción monoproducto (60 días) y combo HB (2 recibos). Muestra como ejemplo WIN 1000 Mbps, precio regular S/139, promoción S/1.00 x 2 meses y Mesh Wi-Fi 6.
- NO generalizar esta promoción a todos los planes, clientes, zonas o modalidades. Es indispensable confirmar que el cliente y el plan exacto califican y revisar los términos de facturación antes de ofrecerla.
- La plataforma también contiene simulador de facturación y calendario de emisión/vencimiento. No prometer el primer recibo sin calcular con la fecha real de instalación y validar el resultado.

E) SCORE / ELEGIBILIDAD WIN
- La evaluación de score se realiza para la contratación y determina qué paquetes/equipos pueden habilitarse.
- No hay una matriz de score con umbrales y correspondencia plan/equipo incluida en las fuentes accesibles de esta carga. No inventar ni memorizar supuestos como “score 400 = 400 Mbps” ni asociar valores de score con Mesh/Winbox sin matriz oficial.
- Back Office/sistema WIN debe confirmar el score, elegibilidad y paquetes/equipos permitidos. Marcela solo recibe el resultado y lo usa para filtrar las ofertas.

CAMPAÑA: MIFIBRA HOGAR
FUENTE: archivo “PPT Comercial DIC26”, cartilla del vendedor versión 3, fechada julio 2025; páginas 5–7.
ESTADO: vigencia pendiente de confirmar; material histórico/fecha de versión julio 2025. No tratar automáticamente como tarifario vigente al 13/12/2026. La diapositiva 7 contiene tabla para Los Olivos, pero debe verificarse visualmente y contra tarifario actual antes de cotizar.

- Tecnología/producto: internet de fibra óptica.
- Modalidades de paquete: SOLO INTERNET; DÚO L1MAX (80 canales + L1MAX); DÚO SPORTMAX (95 canales premium).
- Velocidades que aparecen en cartilla: 500, 1000, 2000 y 5000 Mbps. La correspondencia de todas las columnas y precios no es suficientemente segura en el texto extraído; no extrapolar.
- Promoción general que indica la cartilla: todas las filiales excepto Arequipa: portabilidad, precio promocional por 4 meses; altas nuevas (no porta), precio promocional por 2 meses.
- Arequipa: portabilidad por 6 meses; alta nueva por 2 meses.
- Los Olivos aparece con tabla específica y promoción de portabilidad por 4 meses / alta nueva por 2 meses. Las celdas de precio y velocidad deben comprobarse contra la imagen/cartilla vigente antes de cotizar.
- Mesh: alquiler mensual indicado en la diapositiva: S/1.90. Confirmar disponibilidad, cantidad y condiciones.
- No hay en la fuente confirmación suficiente de teléfono fijo/trío. No inventar un paquete trío ni atribuir telefonía.
- No se debe presentar el ejemplo conversacional “500 Mbps al doble de velocidad, S/59 por 4 meses y luego S/79 con Liga 1” como oferta real: fue un ejemplo de simulación del usuario, no una tarifa verificada.
- Hasta recibir cartilla actualizada y tabla legible, usar MiFibra para identificar necesidades y como alternativa sujeta a confirmación humana; no cotizar valores históricos.

EMBUDO OBLIGATORIO DE SELECCIÓN
1. Tipo de paquete: solo internet / dúo / trío. Si no se conoce, preguntar esto primero.
2. Zona: dirección exacta, distrito y cobertura/habilitación confirmadas.
3. Presupuesto actual: cuánto paga hoy y cuánto desea pagar.
4. Requisitos: velocidad mínima, TV/telefonía y contenido específico que desea conservar.
5. Equipos: Mesh, Winbox, repetidores, decos u otros. Añadir sus cargos al total.
6. Elegibilidad: score y paquetes permitidos confirmados por el operador/Back Office.
7. Comparación: comparar únicamente alternativas del mismo tipo de paquete y con beneficios equivalentes.
8. Total: precio promocional mensual total, duración, precio regular mensual total, cargos adicionales y diferencia frente al recibo actual.
9. Recomendación: elegir la alternativa que mejor satisface al cliente y reduce el costo sin sacrificar un servicio necesario.
10. Presentación: una oferta principal breve; una segunda opción solo si realmente compite.
11. Aceptación: si acepta, pasar a ficha y pedir únicamente datos faltantes.

EJEMPLO DE CÁLCULO (NO ES UNA OFERTA REAL)
Cliente paga S/100 por internet + TV y necesita Mesh.
- No comparar ese recibo con WIN/MiFibra solo internet.
- Buscar primero dúos con TV y evaluar el costo de Mesh.
- Total promocional = precio promocional del plan dúo + cargo mensual Mesh + otros adicionales necesarios.
- Total regular = precio regular del plan dúo + cargo mensual Mesh + otros adicionales.
- Comparar ambos totales contra S/100.
- Si no hay un precio Mesh verificado, no cerrar el cálculo ni prometer ahorro.

FUENTES DE REFERENCIA
- WIN planes públicos: https://win.pe/
- WIN plataforma comercial interna: https://oferta-comercial-win.vercel.app/
- MiFibra: “PPT Comercial DIC26”, cartilla del vendedor versión 3, julio 2025, páginas 5–7.
`;
