import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexto/AuthContext';
import { peticion } from '../servicios/api';
import FormularioIncidencia from '../componentes/FormularioIncidencia';
import MarcaApp from '../componentes/MarcaApp';

const FILTROS = [
  { valor: 'activa', etiqueta: 'Activas' },
  { valor: 'resuelta', etiqueta: 'Resueltas' },
  { valor: 'todas', etiqueta: 'Todas' }
];

function formatearFecha(fecha) {
  return new Date(fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
}

export default function PaginaAdmin() {
  const { usuario, logout, peticionAdmin } = useAuth();

  const [filtro, setFiltro] = useState('activa');
  const [incidencias, setIncidencias] = useState([]);
  const [tipos, setTipos] = useState([]);
  const [espacios, setEspacios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [formulario, setFormulario] = useState(null); // { modo: 'crear' | 'editar', incidencia? }
  const [pendienteBorrar, setPendienteBorrar] = useState(null);

  const cargarIncidencias = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setIncidencias(await peticion(`/api/incidencias?estado=${filtro}`));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [filtro]);

  // Tipos y espacios para el formulario (se cargan una vez)
  useEffect(() => {
    peticion('/api/incidencias/tipos').then(setTipos).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    cargarIncidencias();
  }, [cargarIncidencias]);

  function mostrarAviso(texto) {
    setAviso(texto);
    setTimeout(() => setAviso(null), 3500);
  }

  // Ejecuta una accion de admin, muestra el resultado y recarga la tabla
  async function ejecutar(accion, textoExito) {
    setError(null);
    try {
      await accion();
      mostrarAviso(textoExito);
      await cargarIncidencias();
    } catch (err) {
      setError(err.message);
    }
  }

  async function abrirFormulario(modo, incidencia = null) {
    // Refrescar espacios al crear, para saber cuales ya tienen incidencia activa
    if (modo === 'crear') {
      try {
        setEspacios(await peticion('/api/espacios'));
      } catch (err) {
        setError(err.message);
        return;
      }
    }
    setFormulario({ modo, incidencia });
  }

  async function guardarFormulario(datos) {
    if (formulario.modo === 'crear') {
      await peticionAdmin('/api/incidencias', { metodo: 'POST', cuerpo: datos });
    } else {
      await peticionAdmin(`/api/incidencias/${formulario.incidencia.id}`, { metodo: 'PUT', cuerpo: datos });
    }
    setFormulario(null);
    mostrarAviso(formulario.modo === 'crear' ? 'Incidencia creada' : 'Incidencia actualizada');
    await cargarIncidencias();
  }

  const resolver = (inc) =>
    ejecutar(
      () => peticionAdmin(`/api/incidencias/${inc.id}/resolver`, { metodo: 'PATCH' }),
      'Incidencia marcada como resuelta'
    );

  const reabrir = (inc) =>
    ejecutar(
      () => peticionAdmin(`/api/incidencias/${inc.id}`, { metodo: 'PUT', cuerpo: { estado: 'activa' } }),
      'Incidencia reabierta'
    );

  const borrar = (inc) =>
    ejecutar(async () => {
      await peticionAdmin(`/api/incidencias/${inc.id}`, { metodo: 'DELETE' });
      setPendienteBorrar(null);
    }, 'Incidencia eliminada');

  return (
    <div className="pagina-admin">
      <header className="barra-superior" role="banner">
        <MarcaApp etiqueta="Administración" />
        <div className="barra-acciones">
          <span className="texto-ayuda solo-escritorio">Sesión: <strong>{usuario?.nombre_usuario}</strong></span>
          <Link to="/" className="boton-tactil boton-fantasma" aria-label="Volver al mapa">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
              <line x1="8" y1="2" x2="8" y2="18" />
              <line x1="16" y1="6" x2="16" y2="22" />
            </svg>
            <span className="texto-boton">Volver al mapa</span>
          </Link>
          <button type="button" className="boton-tactil boton-fantasma" onClick={logout} aria-label="Cerrar sesión">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span className="texto-boton">Cerrar sesión</span>
          </button>
        </div>
      </header>

      <main className="admin-contenido">
        <div className="admin-cabecera">
          <h1 className="titulo-panel">Incidencias</h1>
          <div className="fila-botones">
            <div className="filtros" role="group" aria-label="Filtrar por estado">
              {FILTROS.map((f) => (
                <button
                  key={f.valor}
                  type="button"
                  aria-pressed={filtro === f.valor}
                  className={`boton-tactil boton-pequeno ${filtro === f.valor ? 'boton-primario' : 'boton-secundario'}`}
                  onClick={() => setFiltro(f.valor)}
                >
                  {f.etiqueta}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="boton-tactil boton-reportar"
              onClick={() => abrirFormulario('crear')}
              disabled={tipos.length === 0}
            >
              + Nueva incidencia
            </button>
          </div>
        </div>

        {error && <p className="mensaje-error" role="alert">{error}</p>}
        {aviso && <p className="mensaje-exito" role="status">{aviso}</p>}

        {cargando ? (
          <p className="texto-ayuda">Cargando incidencias...</p>
        ) : incidencias.length === 0 ? (
          <p className="texto-ayuda">No hay incidencias con este filtro.</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla-admin">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Espacio</th>
                  <th scope="col">Ubicación</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Descripción</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Fecha</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {incidencias.map((inc) => (
                  <tr key={inc.id}>
                    <td data-etiqueta="#">{inc.id}</td>
                    <td data-etiqueta="Espacio">{inc.nombre_espacio}</td>
                    <td data-etiqueta="Ubicación">Bloque {inc.bloque} · P{inc.planta}</td>
                    <td data-etiqueta="Tipo">
                      <span className="punto-color" style={{ backgroundColor: inc.color_tipo || '#f59e0b' }} aria-hidden="true" />
                      {inc.nombre_tipo || inc.tipo}
                    </td>
                    <td data-etiqueta="Descripción" className="celda-descripcion">{inc.descripcion || '—'}</td>
                    <td data-etiqueta="Estado">
                      <span className={`etiqueta-estado estado-${inc.estado}`}>{inc.estado}</span>
                    </td>
                    <td data-etiqueta="Fecha">{formatearFecha(inc.fecha_incidencia)}</td>
                    <td data-etiqueta="Acciones" className="celda-acciones">
                      {pendienteBorrar === inc.id ? (
                        <div className="acciones">
                          <span>¿Borrar?</span>
                          <button type="button" className="boton-tactil boton-pequeno boton-peligro" onClick={() => borrar(inc)}>
                            Sí, borrar
                          </button>
                          <button type="button" className="boton-tactil boton-pequeno boton-secundario" onClick={() => setPendienteBorrar(null)}>
                            No
                          </button>
                        </div>
                      ) : (
                        <div className="acciones">
                          <button type="button" className="boton-tactil boton-pequeno boton-secundario" onClick={() => abrirFormulario('editar', inc)}>
                            Editar
                          </button>
                          {inc.estado === 'activa' ? (
                            <button type="button" className="boton-tactil boton-pequeno boton-exito" onClick={() => resolver(inc)}>
                              Resolver
                            </button>
                          ) : (
                            <button type="button" className="boton-tactil boton-pequeno boton-secundario" onClick={() => reabrir(inc)}>
                              Reabrir
                            </button>
                          )}
                          <button type="button" className="boton-tactil boton-pequeno boton-peligro" onClick={() => setPendienteBorrar(inc.id)}>
                            Borrar
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="texto-ayuda">
          Las incidencias de ascensores y escaleras se aplican a ambas plantas: editar, resolver o borrar una afecta también a la otra.
        </p>
      </main>

      {formulario && (
        <FormularioIncidencia
          modo={formulario.modo}
          incidencia={formulario.incidencia}
          tipos={tipos}
          espacios={espacios}
          onGuardar={guardarFormulario}
          onCerrar={() => setFormulario(null)}
        />
      )}
    </div>
  );
}
