# Taller V — Grupo 5: Rediseño de red logística y SLA

Mapa de Decisión Logística y Simulador de SLA sobre la base `ecommerce_taller` (MongoDB Atlas).

## Estructura

| Archivo | Para qué sirve |
|---|---|
| `Grupo5_exploracion*.mongodb.js` | Exploración de calidad de datos en MongoDB (Playground de VS Code) |
| `Grupo5_pipeline_corredores.mongodb.js` | Métricas por corredor (región × canal) calculadas en el servidor |
| `Grupo5_extraccion_ordenes.mongodb.js` | Extracción plana por orden (insumo del notebook) |
| `ordenes_planas.json` | Esa extracción ya limpia (sin datos personales) |
| `Grupo5_SLA_Logistica.ipynb` | Pipeline, calidad de datos, pruebas, clustering, impacto y generación del `.joblib` |
| `modelo_sla_grupo5.joblib` | Artefacto que lee la app |
| `app_sla.py` | App de Streamlit (no se conecta a MongoDB) |
| `requirements.txt` | Dependencias de la app |

## Cómo reproducir

1. Con conexión a Atlas: define `MONGODB_URI` en tu entorno y ejecuta el notebook. Sin conexión usa `ordenes_planas.json`.
2. Ejecuta todas las celdas: se genera `modelo_sla_grupo5.joblib`.
3. Lanza la app:

```
pip install -r requirements.txt
streamlit run app_sla.py
```

## Publicación

Streamlit Community Cloud → repositorio de este proyecto → archivo principal `app_sla.py`.
No subir credenciales: la app solo necesita el `.joblib`.
