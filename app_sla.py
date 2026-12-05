"""Mapa de Decisión Logística y Simulador de SLA — Grupo 5.

Ejecutar:  streamlit run app_sla.py
Requiere en la misma carpeta el artefacto `modelo_sla_grupo5.joblib` (lo genera el notebook
`Grupo5_SLA_Logistica.ipynb`). La app no se conecta a MongoDB: solo lee el artefacto.
"""
from pathlib import Path

import altair as alt
import joblib
import numpy as np
import pandas as pd
import streamlit as st

RUTA = Path(__file__).with_name("modelo_sla_grupo5.joblib")

st.set_page_config(page_title="Simulador de SLA — Grupo 5", layout="wide")

if not RUTA.exists():
    st.error("No se encontró `modelo_sla_grupo5.joblib`. Ejecuta primero el notebook `Grupo5_SLA_Logistica.ipynb` "
             "y deja el archivo junto a `app_sla.py`.")
    st.stop()


@st.cache_resource
def cargar():
    return joblib.load(RUTA)


M = cargar()
P = M["parametros"]
G = M["global_stats"]
corr = M["corredores"].copy()
MIN_ENT = P["min_entregas"]
t_global = np.array(M["tiempos_global"])
paises = sorted(M["pais_a_region"])

st.title("Mapa de Decisión Logística y Simulador de SLA")
st.caption(
    f"Artefacto v{M['version']} · creado {M['creado']} · fuente: {M['fuente']} · "
    f"tiempo medido sobre órdenes {', '.join(P['estados_tiempo'])} (tiempos negativos excluidos)"
)

# ------------------------------------------------------------------ entrada
with st.sidebar:
    st.header("Ruta a evaluar")
    pais = st.selectbox("País de destino", paises, index=paises.index("Martinique") if "Martinique" in paises else 0)
    region = M["pais_a_region"][pais]
    st.caption(f"Corredor geográfico (región): **{region}**")
    canal = st.selectbox("Canal de venta", M["canales"])
    metodo = st.selectbox("Método de pago", ["(todos)"] + M["metodos"])
    st.header("Política de servicio")
    pct = st.slider("Percentil seguro de entrega", 50, 99, int(round(P["pct_default"] * 100)),
                    help="Más alto = menos incumplimientos pero promesa más larga.")
    st.header("Escenario (hipótesis)")
    reduccion = st.slider("Reducción esperada de cancelación (puntos porcentuales)", 0.0, 10.0, 0.0, 0.5,
                          help="Supuesto del usuario, no un resultado del modelo.")

q = pct / 100
fila = corr[(corr.region == region) & (corr.canal == canal)].iloc[0]
t_corr = np.array(M["tiempos_corredor"].get(f"{region}|{canal}", []))
evidencia_ok = len(t_corr) >= MIN_ENT

p_glob = float(np.ceil(np.quantile(t_global, q)))
sla = float(np.ceil(np.quantile(t_corr, q))) if evidencia_ok else p_glob
origen = "propio del corredor" if evidencia_ok else "global (el corredor no tiene entregas suficientes)"

# ------------------------------------------------------------------ indicadores
st.subheader(f"{region} · {canal}")
c1, c2, c3, c4, c5 = st.columns(5)
c1.metric("Órdenes del corredor", int(fila.n))
c2.metric("Entregas medibles", len(t_corr))
c3.metric("Cancelación", f"{100 * fila.tasa_canc:.1f}%", f"{100 * (fila.tasa_canc - G['tasa_canc']):+.1f} pp vs global", delta_color="inverse")
c4.metric("Mediana de entrega", f"{fila.mediana:.0f} d")
c5.metric("IQR (dispersión)", f"{fila.iqr:.0f} d", f"{fila.iqr - G['iqr']:+.0f} d vs global", delta_color="inverse")

st.markdown(f"### Promesa recomendada: **{sla:.0f} días**  \n"
            f"Percentil {pct} · SLA {origen}. Cubre ≈ {pct}% de las entregas observadas; "
            f"≈ {100 - pct}% llegaría fuera de plazo.")

# ------------------------------------------------------------------ alertas
st.subheader("Alertas operativas")
alertas = []
if not evidencia_ok:
    alertas.append(("warning", f"**Evidencia insuficiente:** solo {len(t_corr)} entregas medibles (mínimo {MIN_ENT}). "
                               "No se recomienda una política firme para este corredor; se usa el SLA global."))
if fila.iqr > 1.2 * G["iqr"]:
    alertas.append(("warning", f"**Alta dispersión:** IQR {fila.iqr:.0f} d frente a {G['iqr']:.0f} d global. La promesa es poco predecible."))
if fila.p_canc < 0.05:
    firme = fila.p_canc_fdr < 0.05
    alertas.append(("error" if firme else "warning",
                    f"**Cancelación elevada:** {100 * fila.tasa_canc:.1f}% {'supera' if firme else 'parece superar'} la global "
                    f"({100 * G['tasa_canc']:.1f}%). p = {fila.p_canc:.3f}; ajustado por comparaciones múltiples p = {fila.p_canc_fdr:.2f}."))
if fila.auditoria == "Auditar":
    alertas.append(("error", "**Auditar operador logístico:** el exceso de cancelación o de P90 es estadísticamente sólido."))
elif fila.auditoria == "Vigilar":
    alertas.append(("info", "**En vigilancia:** hay indicios, pero sin significancia tras corregir por comparaciones múltiples. Reevaluar con más datos."))
if fila.nivel_riesgo == "Riesgo bajo" and not evidencia_ok:
    alertas.append(("info", "El perfil de 'riesgo bajo' de este corredor se apoya en pocas entregas; no usarlo para relajar controles."))
if metodo != "(todos)":
    mt = M["metodos_tabla"].set_index("metodo").loc[metodo]
    msg = (f"**Método {metodo}:** cancelación {100 * mt.tasa_canc:.1f}% (IC95 {100 * mt.ic95_inf:.1f}–{100 * mt.ic95_sup:.1f}%) "
           f"frente a {100 * G['tasa_canc']:.1f}% global; p = {mt.p_vs_resto:.2f}.")
    if mt.p_vs_resto < 0.05:
        alertas.append(("warning", msg + " Diferencia significativa: validar operativamente antes de restringir (asociación ≠ causalidad)."))
    else:
        alertas.append(("success", msg + " **Sin evidencia para restringir este método.**"))
if not alertas:
    alertas.append(("success", "Sin alertas: evidencia suficiente, dispersión y cancelación dentro de lo esperado."))
for nivel, texto in alertas:
    getattr(st, nivel)(texto)
st.caption(f"Perfil del corredor ({M['cluster']['algoritmo']}, k={M['cluster']['k']}): **{fila.nivel_riesgo}** · "
           f"estado de auditoría: **{fila.auditoria}**. El perfil es descriptivo: la estructura de clústeres es débil (ver notebook).")

# ------------------------------------------------------------------ gráficos
izq, der = st.columns(2)
with izq:
    st.markdown("**Distribución acumulada de entregas y promesa**")
    series = []
    for nombre, arr in [("Global", t_global), ("Corredor", t_corr)]:
        if len(arr):
            s = pd.DataFrame({"días": np.sort(arr)}); s["acum"] = np.arange(1, len(s) + 1) / len(s); s["serie"] = nombre
            series.append(s)
    linea = alt.Chart(pd.concat(series)).mark_line(interpolate="step-after").encode(
        x=alt.X("días:Q", title="días de entrega"),
        y=alt.Y("acum:Q", title="proporción entregada", scale=alt.Scale(domain=[0, 1])),
        color=alt.Color("serie:N", title=None))
    regla = alt.Chart(pd.DataFrame({"días": [sla]})).mark_rule(color="red", strokeDash=[5, 4]).encode(x="días:Q")
    st.altair_chart(linea + regla, use_container_width=True)
with der:
    st.markdown("**Costo de la promesa: días vs entregas fuera de plazo**")
    base = t_corr if evidencia_ok else t_global
    pcts = np.arange(50, 100)
    curva = pd.DataFrame({"percentil": pcts, "promesa": [float(np.ceil(np.quantile(base, p / 100))) for p in pcts]})
    curva["fuera_de_plazo"] = [100 * float(np.mean(base > v)) for v in curva.promesa]
    ch = alt.Chart(curva).mark_line().encode(
        x=alt.X("promesa:Q", title="promesa (días)"), y=alt.Y("fuera_de_plazo:Q", title="% entregas fuera de plazo"),
        tooltip=["percentil", "promesa", alt.Tooltip("fuera_de_plazo:Q", format=".1f")])
    marca = alt.Chart(pd.DataFrame({"promesa": [sla], "fuera_de_plazo": [100 * float(np.mean(base > sla))]})
                      ).mark_point(size=120, color="red", filled=True).encode(x="promesa:Q", y="fuera_de_plazo:Q")
    st.altair_chart(ch + marca, use_container_width=True)

# ------------------------------------------------------------------ mapa
st.subheader("Mapa de decisión: todos los corredores")
vista = st.radio("Colorear por", ["Cancelación (%)", f"SLA recomendado P{pct} (días)", "Entregas medibles"], horizontal=True)
mapa = corr.copy()
mapa["sla"] = [float(np.ceil(np.quantile(M["tiempos_corredor"][f"{r}|{c}"], q)))
               if len(M["tiempos_corredor"][f"{r}|{c}"]) >= MIN_ENT else p_glob
               for r, c in zip(mapa.region, mapa.canal)]
mapa["cancelacion"] = 100 * mapa.tasa_canc
campo, esquema = {"Cancelación (%)": ("cancelacion", "orangered"),
                  f"SLA recomendado P{pct} (días)": ("sla", "blues"),
                  "Entregas medibles": ("n_ent", "greens")}[vista]
hm = alt.Chart(mapa).mark_rect().encode(
    x=alt.X("canal:N", title=None), y=alt.Y("region:N", title=None),
    color=alt.Color(f"{campo}:Q", scale=alt.Scale(scheme=esquema), title=vista),
    tooltip=["region", "canal", "n", "n_ent", alt.Tooltip("cancelacion:Q", format=".1f"), "sla", "auditoria", "nivel_riesgo"])
etiquetas = alt.Chart(mapa).mark_text(fontSize=11).encode(x="canal:N", y="region:N", text=alt.Text(f"{campo}:Q", format=".0f"))
st.altair_chart((hm + etiquetas).properties(height=320), use_container_width=True)

# ------------------------------------------------------------------ impacto
st.subheader("Impacto y escenario")
ex = M["exposicion"].iloc[0]
i1, i2, i3 = st.columns(3)
i1.metric("Monto en riesgo (canceladas + devueltas)", f"${(ex.monto_cancelado + ex.monto_devuelto) / 1e6:.2f} M",
          f"{100 * ex['%_monto_en_riesgo']:.0f}% del monto vendido", delta_color="off")
prom_canc = ex.monto_cancelado / ex.canceladas
ordenes_evit = reduccion / 100 * ex["órdenes"]
i2.metric("Órdenes recuperadas (escenario)", f"{ordenes_evit:.0f}")
i3.metric("Ventas recuperadas (escenario)", f"${ordenes_evit * prom_canc / 1e3:,.0f} mil")
st.caption("El escenario usa el monto promedio de las órdenes canceladas y **es una hipótesis del usuario**, no un pronóstico del modelo.")
with st.expander("¿Conviene diferenciar el SLA por corredor? (validación cruzada)"):
    st.dataframe(M["impacto"].round(3), use_container_width=True, hide_index=True)
    st.write("La promesa diferenciada cubre **menos** entregas que la global a cambio de acortar la promesa unos días. "
             "Con los datos actuales no hay evidencia de que diferenciar mejore el servicio; por eso la base recomendada es el SLA global.")
with st.expander("Calidad de datos considerada"):
    st.dataframe(M["calidad"].to_frame("valor"), use_container_width=True)
