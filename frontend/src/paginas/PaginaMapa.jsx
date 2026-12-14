import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import MapaCentro from "../componentes/MapaCentro";
import MarcaApp from "../componentes/MarcaApp";
import ModalReportar from "../componentes/ModalReportar";
import ModalRuta from "../componentes/ModalRuta";
import { API_URL } from "../config";

export default function PaginaMapa() {
    const [espacioSeleccionado, setEspacioSeleccionado] = useState(null);
    const [espacios, setEspacios] = useState([]);

    // Estados de rutas (normal e IA)
    const [modalRutaAbierto, setModalRutaAbierto] = useState(false);
    const [resultadoRuta, setResultadoRuta] = useState(null);

    const manejarCargaEspacios = useCallback(lista => {
        setEspacios(lista);
    }, []);

    const rutaActiva = useMemo(() => resultadoRuta?.ruta || [], [resultadoRuta]);

    // Estados del flujo de reporte de incidencias
    const [modalReportarAbierto, setModalReportarAbierto] = useState(false);
    const [modoReporte, setModoReporte] = useState(false);
    const [tipoIncidencia, setTipoIncidencia] = useState(null);
    const [descripcionReporte, setDescripcionReporte] = useState("");
    const [espacioReporteDirecto, setEspacioReporteDirecto] = useState(null);
    const [actualizadorIncidencias, setActualizadorIncidencias] = useState(0);
    const [mensajeNotificacion, setMensajeNotificacion] = useState(null);

    // Reportar desde el popup de un aula
    function reportarDesdeEspacio(espacio) {
        if (espacio.tiene_incidencia) {
            alert("Este espacio ya tiene una incidencia activa registrada. No se pueden marcar más.");
            return;
        }
        setEspacioReporteDirecto(espacio);
        setEspacioSeleccionado(null);
        setModalReportarAbierto(true);
    }

    // Al elegir el tipo de incidencia en el modal
    function seleccionarTipoIncidencia(tipo, descripcion = "") {
        setModalReportarAbierto(false);

        if (espacioReporteDirecto) {
            // Si ya sabemos el espacio, guardamos directo
            guardarIncidencia({ tipo, id_espacio: espacioReporteDirecto.id, descripcion });
            setEspacioReporteDirecto(null);
        } else {
            // Si se pulso el boton de arriba, pedimos tocar el mapa
            setTipoIncidencia(tipo);
            setDescripcionReporte(descripcion || "");
            setEspacioSeleccionado(null); // la tarjeta taparia la barra de confirmacion
            setModoReporte(true);
        }
    }

    // Enviar la incidencia a la API de Express
    async function guardarIncidencia({ tipo, id_espacio, descripcion }) {
        try {
            const textoDescripcion =
                descripcion && String(descripcion).trim()
                    ? String(descripcion).trim()
                    : "Incidencia reportada en quiosco";
            const respuesta = await fetch(`${API_URL}/api/incidencias`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id_espacio,
                    tipo,
                    descripcion: textoDescripcion,
                }),
            });

            const datos = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(datos.error || "Error al guardar la incidencia");
            }

            setModoReporte(false);
            setTipoIncidencia(null);
            setDescripcionReporte("");
            setActualizadorIncidencias(prev => prev + 1);

            const textoExito =
                datos.total_afectados > 1
                    ? "Incidencia registrada y aplicada a ambas plantas del edificio."
                    : "Incidencia registrada con éxito en el mapa.";
            setMensajeNotificacion(textoExito);
            setTimeout(() => setMensajeNotificacion(null), 4000);
        } catch (error) {
            console.error("Error al guardar incidencia:", error);
            alert(error.message || "No se pudo registrar la incidencia.");
        }
    }

    function cancelarReporte() {
        setModoReporte(false);
        setTipoIncidencia(null);
        setDescripcionReporte("");
        setEspacioReporteDirecto(null);
    }

    function confirmarReporteMapa({ tipo, id_espacio }) {
        guardarIncidencia({ tipo, id_espacio, descripcion: descripcionReporte });
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%" }}>
            {/* Barra superior */}
            <header className="barra-superior" role="banner">
                <MarcaApp etiqueta="Panel táctil" />

                <div className="barra-acciones">
                    <button
                        type="button"
                        onClick={() => setModalRutaAbierto(true)}
                        className="boton-tactil boton-primario"
                        aria-label="Calcular ruta"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            width="20"
                            height="20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <polygon points="3 11 22 2 13 21 11 13 3 11" />
                        </svg>
                        <span className="texto-boton">Rutas</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setModalReportarAbierto(true)}
                        className="boton-tactil boton-reportar"
                        aria-label="Reportar incidencia"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            width="20"
                            height="20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
                            <line x1="12" y1="9" x2="12" y2="13" />
                            <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                        <span className="texto-boton">Reportar</span>
                    </button>

                    <Link to="/admin" className="boton-tactil boton-fantasma" aria-label="Administración">
                        <svg
                            viewBox="0 0 24 24"
                            width="20"
                            height="20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <rect x="4" y="11" width="16" height="10" rx="2" />
                            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                        </svg>
                        <span className="texto-boton">Admin</span>
                    </Link>
                </div>
            </header>

            {/* Mapa interactivo */}
            <main style={{ flex: 1, position: "relative", overflow: "hidden" }}>
                <MapaCentro
                    onSeleccionarEspacio={espacio => setEspacioSeleccionado(espacio)}
                    onCargarEspacios={manejarCargaEspacios}
                    modoReporte={modoReporte}
                    tipoIncidenciaAReportar={tipoIncidencia}
                    onConfirmarReporte={confirmarReporteMapa}
                    onCancelarReporte={cancelarReporte}
                    actualizadorIncidencias={actualizadorIncidencias}
                    rutaActiva={rutaActiva}
                />

                {/* Panel flotante de informacion de la ruta calculada */}
                {resultadoRuta && (
                    <aside className="panel-ruta">
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: "12px",
                            }}
                        >
                            <span style={{ fontWeight: 700, color: "#38bdf8", fontSize: "0.95rem" }}>
                                Ruta Activa en el Mapa
                            </span>
                            <button
                                type="button"
                                onClick={() => setResultadoRuta(null)}
                                style={{
                                    background: "transparent",
                                    border: "1px solid var(--borde-suave)",
                                    color: "var(--texto-atenuado)",
                                    padding: "3px 8px",
                                    borderRadius: "6px",
                                    cursor: "pointer",
                                    fontSize: "0.8rem",
                                }}
                            >
                                Limpiar ruta
                            </button>
                        </div>

                        <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--texto-principal)" }}>
                            {resultadoRuta.motivo}
                        </p>

                        {resultadoRuta.barreras_evitadas && resultadoRuta.barreras_evitadas.length > 0 && (
                            <div style={{ fontSize: "0.78rem", color: "#fbbf24", marginTop: "2px" }}>
                                Aviso: Se han evitado {resultadoRuta.barreras_evitadas.length} barreras o pasos
                                inaccesibles.
                            </div>
                        )}
                    </aside>
                )}

                {/* Tarjeta de informacion del espacio seleccionado */}
                {espacioSeleccionado && (
                    <aside
                        className={`tarjeta-espacio ${espacioSeleccionado.tiene_incidencia ? "tarjeta-espacio--incidencia" : ""}`}
                    >
                        <div>
                            <h3 style={{ margin: 0, fontSize: "1.1rem" }}>{espacioSeleccionado.nombre}</h3>
                            <p style={{ margin: "2px 0 0", fontSize: "0.85rem", color: "var(--texto-secundario)" }}>
                                Bloque {espacioSeleccionado.bloque} • Planta {espacioSeleccionado.planta} •{" "}
                                {espacioSeleccionado.tipo}
                            </p>
                            <p
                                style={{
                                    margin: "4px 0 0",
                                    fontSize: "0.85rem",
                                    fontWeight: 700,
                                    color: espacioSeleccionado.tiene_incidencia
                                        ? "#f87171"
                                        : espacioSeleccionado.es_accesible
                                          ? "#4ade80"
                                          : "#f87171",
                                }}
                            >
                                {espacioSeleccionado.tiene_incidencia
                                    ? "Inaccesible por incidencia activa"
                                    : espacioSeleccionado.es_accesible
                                      ? "Adaptado para movilidad reducida"
                                      : "Acceso no adaptado para movilidad reducida"}
                            </p>
                            {espacioSeleccionado.incidencia && (
                                <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "#fecaca" }}>
                                    {espacioSeleccionado.incidencia.nombre_tipo || espacioSeleccionado.incidencia.tipo}
                                    {espacioSeleccionado.incidencia.descripcion &&
                                        ` — "${espacioSeleccionado.incidencia.descripcion}"`}
                                </p>
                            )}
                        </div>
                        <div className="tarjeta-espacio-botones">
                            {!espacioSeleccionado.tiene_incidencia && (
                                <button
                                    type="button"
                                    className="boton-tactil boton-reportar boton-pequeno"
                                    onClick={() => reportarDesdeEspacio(espacioSeleccionado)}
                                >
                                    Reportar incidencia
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setEspacioSeleccionado(null)}
                                style={{
                                    background: "transparent",
                                    color: "var(--texto-atenuado)",
                                    border: "1px solid var(--borde-suave)",
                                    padding: "6px 12px",
                                    borderRadius: "6px",
                                    cursor: "pointer",
                                }}
                            >
                                Cerrar
                            </button>
                        </div>
                    </aside>
                )}

                {/* Notificacion flotante de exito */}
                {mensajeNotificacion && (
                    <aside role="status" className="notificacion-flotante">
                        {mensajeNotificacion}
                    </aside>
                )}
            </main>

            {/* Modales */}
            <ModalRuta
                abierto={modalRutaAbierto}
                onCerrar={() => setModalRutaAbierto(false)}
                espacios={espacios}
                onRutaCalculada={datos => setResultadoRuta(datos)}
            />

            <ModalReportar
                abierto={modalReportarAbierto}
                onCerrar={() => setModalReportarAbierto(false)}
                onSeleccionarTipo={seleccionarTipoIncidencia}
            />
        </div>
    );
}
