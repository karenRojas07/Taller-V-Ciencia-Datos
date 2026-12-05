# Taller V — Grupo 5: Rediseño de red logística y Acuerdos de Nivel de Servicio (SLA)

Mapa de Decisión Logística y Simulador de SLA sobre la base `ecommerce_taller` (MongoDB Atlas).
Taller V de la Especialización en Ciencia de Datos: *Proyectos de decisión con aprendizaje no supervisado y MongoDB*.


## Enlaces

| Entregable | Enlace |
|---|---|
| Repositorio colaborativo (GitHub) | https://github.com/karenRojas07/Taller-V-Ciencia-Datos |
| Informe HTML (GitHub Pages) | https://karenrojas07.github.io/Taller-V-Ciencia-Datos/Taller_V_Grupo_5_Logistica_SLA.html |
| App de Streamlit | https://taller-v-ciencia-datos-97hjnyzn5lduymbo5lepqu.streamlit.app/ |

## Integrantes del Grupo 5

| Integrante | Rol |
|---|---|
| Nelson Guerrero | Estudiante |
| Edward Bonilla | Estudiante |
| Karen Rojas | Estudiante |

## 1. Problema de negocio

El equipo logístico necesita decidir **qué tiempo de entrega prometer** (SLA) por corredor y canal, **qué operadores auditar** y **si conviene restringir algún método de pago**, a partir de lo que realmente ocurre con las órdenes.

| Decisión | Pregunta que responde el proyecto |
|---|---|
| SLA por corredor/canal | ¿Qué plazo cubre al 90 % de las entregas y cuántas llegarían tarde? ¿Vale la pena diferenciar por corredor? |
| Auditoría de operador | ¿Algún corredor tiene cancelación o tiempos significativamente peores que el resto? |
| Restricción de método de pago | ¿Algún método tiene una tasa de fallo distinta de forma estadísticamente sólida? |

## 2. Datos y definiciones

- **Fuente:** colección de órdenes de `ecommerce_taller`, unida con `clientes` por `id_cliente` para obtener país y ciudad. 1 500 órdenes.
- **Corredor** = región geográfica × canal de venta (9 regiones × 3 canales). Se agrupa por región porque las muestras por país o ciudad son demasiado pequeñas para inferir.
- **Método de pago normalizado:** PSE, Tarjeta crédito, Tarjeta, Efectivo.
- **Fallo** = orden *Cancelada* o *Devuelta*.
- **Tiempo de entrega:** se mide sobre órdenes *Entregada* y *Devuelta*; se excluyen los tiempos negativos (error de calidad de datos).
- **Evidencia mínima:** un corredor necesita al menos 30 entregas medibles para tener un SLA propio; si no, la app usa el SLA global y lo advierte.

## 3. Metodología

**Ingeniería en MongoDB.** Playgrounds de exploración de calidad de datos y un pipeline de agregación (`$lookup`, mapeo de región, normalización de pago) que calcula por corredor la mediana, el IQR y la tasa de cancelación en el servidor.

**Pruebas estadísticas.** Chi-cuadrado y Kruskal-Wallis para comparar regiones, canales y métodos; prueba binomial por corredor con corrección de comparaciones múltiples (Benjamini-Hochberg, FDR); intervalos de Wilson y bootstrap.

**Modelado no supervisado (datos mixtos).** Se compararon dos algoritmos sobre el perfil de cada corredor:
- K-Prototypes
- Distancia de Gower + clustering jerárquico

Criterios: silhouette, Davies-Bouldin, estabilidad (ARI) y prueba de permutación; clústeres de al menos 3 corredores.

**Impacto.** Validación cruzada del SLA global frente al diferenciado, y monto en riesgo por cancelaciones y devoluciones.

## 4. Resultados principales

| Hallazgo | Resultado |
|---|---|
| Tasa de fallo | 66 % de las órdenes (32,5 % canceladas + 33,9 % devueltas) |
| Monto en riesgo | 66,4 % del monto vendido |
| Diferencias por región, canal o método | No significativas (p entre 0,19 y 0,92) |
| SLA global P90 | **105 días**, ≈ 6,1 % de entregas fuera de plazo |
| Otros percentiles | P80: 84 d (12,6 %) · P95: 113 d (3,1 %) |
| Corredor más llamativo | Asia Sur y Oriental × Web: cancelación 45,1 %, p = 0,018, pero p ajustado (FDR) = 0,48 → *vigilancia*, no auditoría |
| Clustering | K-Prototypes, k = 2: silhouette 0,261, permutación p = 0,041, ARI = 0,659 → estructura **débil** |
| SLA diferenciado vs global | P90: −1,9 pp de cobertura (IC −4,7 a +0,4); P95: −2,5 pp (IC −4,7 a −0,2) |

## 5. Decisiones recomendadas

1. **SLA:** adoptar un SLA **global P90 = 105 días** (o P95 = 113 d si se prioriza cumplir). Diferenciar por corredor no mejora la cobertura con los datos actuales.
2. **Auditoría de operadores:** ningún corredor supera el umbral de auditoría tras corregir por comparaciones múltiples. Se deja **Asia Sur y Oriental × Web en vigilancia** y se reevalúa con más datos.
3. **Método de pago:** **no hay evidencia para restringir** ninguno.
4. **Problema sistémico:** el 66 % de fallos no se explica por región, canal ni método; la causa probable está en el proceso general (cancelaciones y devoluciones), y ahí está el mayor impacto económico.

## 6. Limitaciones

- La estructura de clústeres es débil: el perfil de riesgo es descriptivo, no un criterio de decisión por sí solo.
- Las diferencias observadas son asociaciones, no causalidad.
- El impacto se expresa en métricas operativas y montos de las órdenes; no se usaron costos reales por entrega tardía, cancelación o auditoría.
- El escenario de reducción de cancelación en la app es una hipótesis del usuario, no un pronóstico del modelo.

## 7. La app (Streamlit)

La app **no se conecta a MongoDB**: solo lee `modelo_sla_grupo5.joblib`.

- Entradas: país (se mapea a región), canal, método de pago, percentil seguro (50–99, por defecto 90) y escenario de reducción de cancelación.
- Salidas: promesa recomendada en días, indicadores del corredor (órdenes, cancelación, mediana, IQR), alertas operativas, curva acumulada de entregas, costo de la promesa (días vs % fuera de plazo), mapa de calor de todos los corredores e impacto del escenario.
- Alertas: evidencia insuficiente, alta dispersión, cancelación elevada (con y sin ajuste FDR), auditar/vigilar y método de pago.

## 8. Estructura del repositorio

| Archivo | Para qué sirve |
|---|---|
| `Grupo5_exploracion*.mongodb.js` | Exploración de calidad de datos en MongoDB (Playground de VS Code) |
| `Grupo5_pipeline_corredores.mongodb.js` | Métricas por corredor (región × canal) calculadas en el servidor |
| `Grupo5_extraccion_ordenes.mongodb.js` | Extracción plana por orden (insumo del notebook) |
| `ordenes_planas.json` | Esa extracción ya limpia (sin datos personales) |
| `Grupo5_SLA_Logistica.ipynb` | Pipeline, calidad de datos, pruebas, clustering, impacto y generación del `.joblib` |
| `modelo_sla_grupo5.joblib` | Artefacto que lee la app |
| `app_sla.py` | App de Streamlit |
| `requirements.txt` | Dependencias de la app |
| `.streamlit/config.toml` | Configuración de Streamlit |
| `Taller_V_Grupo_5_Logistica_SLA.html` | Informe HTML generado, publicado en GitHub Pages (ver Enlaces) |

## 9. Cómo reproducir

1. Con conexión a Atlas: define `MONGODB_URI` en tu entorno y ejecuta el notebook. Sin conexión, el notebook usa `ordenes_planas.json`.
2. Ejecuta todas las celdas: se genera `modelo_sla_grupo5.joblib`.
3. Lanza la app:

```
pip install -r requirements.txt
streamlit run app_sla.py
```

## 10. Publicación

- **App:** Streamlit Community Cloud → repositorio [Taller-V-Ciencia-Datos](https://github.com/karenRojas07/Taller-V-Ciencia-Datos), rama `master` → archivo principal `app_sla.py`.
- **Informe:** GitHub Pages sirve `Taller_V_Grupo_5_Logistica_SLA.html` desde el mismo repositorio.

No subir credenciales: la app solo necesita el `.joblib`. Si la carga del `.joblib` falla en la nube, usa la misma versión de Python y fija `pandas` y `numpy` a las versiones con que se generó.
