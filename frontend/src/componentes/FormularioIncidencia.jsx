import { useEffect, useState } from 'react';

// Modal para crear (modo "crear") o editar (modo "editar") una incidencia
export default function FormularioIncidencia({ modo, incidencia, tipos, espacios, onGuardar, onCerrar }) {
  const esEdicion = modo === 'editar';

  const [idEspacio, setIdEspacio] = useState(incidencia?.id_espacio ?? '');
  const [tipo, setTipo] = useState(incidencia?.tipo ?? tipos[0]?.id ?? '');
  const [descripcion, setDescripcion] = useState(incidencia?.descripcion ?? '');
  const [estado, setEstado] = useState(incidencia?.estado ?? 'activa');
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  // Cerrar con la tecla Escape
  useEffect(() => {
    function alPulsarTecla(e) {
      if (e.key === 'Escape') onCerrar();
    }
    window.addEventListener('keydown', alPulsarTecla);
    return () => window.removeEventListener('keydown', alPulsarTecla);
  }, [onCerrar]);

  // Agrupar espacios por bloque y planta para el <select>
  const grupos = espacios.reduce((acc, e) => {
    const clave = `Bloque ${e.bloque} · Planta ${e.planta}`;
    (acc[clave] ||= []).push(e);
    return acc;
  }, {});

  async function enviar(evento) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);
    try {
      const datos = esEdicion
        ? { tipo, descripcion, estado }
        : { id_espacio: idEspacio, tipo, descripcion };
      await onGuardar(datos);
    } catch (err) {
      setError(err.message);
      setGuardando(false);
    }
  }

  return (
    <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-formulario-incidencia">
      <form className="modal-panel formulario" onSubmit={enviar}>
        <h2 id="titulo-formulario-incidencia" className="titulo-panel">
          {esEdicion ? `Editar incidencia #${incidencia.id}` : 'Nueva incidencia'}
        </h2>

        <label className="campo">
          <span>Espacio</span>
          {esEdicion ? (
            <input type="text" value={incidencia.nombre_espacio} disabled />
          ) : (
            <select required value={idEspacio} onChange={(e) => setIdEspacio(e.target.value)}>
              <option value="" disabled>Selecciona un espacio...</option>
              {Object.entries(grupos).map(([grupo, lista]) => (
                <optgroup key={grupo} label={grupo}>
                  {lista.map((e) => (
                    <option key={e.id} value={e.id} disabled={e.tiene_incidencia}>
                      {e.nombre}{e.tiene_incidencia ? ' (ya tiene incidencia activa)' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </label>

        <label className="campo">
          <span>Tipo</span>
          <select required value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>{t.nombre}</option>
            ))}
          </select>
        </label>

        <label className="campo">
          <span>Descripción</span>
          <textarea
            rows={3}
            maxLength={500}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Detalle opcional de la incidencia"
          />
        </label>

        {esEdicion && (
          <label className="campo">
            <span>Estado</span>
            <select value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="activa">Activa</option>
              <option value="resuelta">Resuelta</option>
            </select>
          </label>
        )}

        {error && <p className="mensaje-error" role="alert">{error}</p>}

        <div className="fila-botones">
          <button type="button" className="boton-tactil boton-secundario" onClick={onCerrar}>
            Cancelar
          </button>
          <button
            type="submit"
            className="boton-tactil boton-primario"
            disabled={guardando || (!esEdicion && !idEspacio) || !tipo}
          >
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}
