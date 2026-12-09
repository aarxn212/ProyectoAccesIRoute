// Modal para calcular rutas normales (por grafo) o asistidas por IA
import { useEffect, useRef, useState } from 'react';
import { API_URL } from '../config';
import useReconocimientoVoz from '../hooks/useReconocimientoVoz';

export default function ModalRuta({ abierto, onCerrar, espacios = [], onRutaCalculada }) {
  const [modo, setModo] = useState('normal'); // 'normal' | 'ia'
  const [peticionTexto, setPeticionTexto] = useState('');
  const [idOrigen, setIdOrigen] = useState('');
  const [idDestino, setIdDestino] = useState('');
  const [soloAccesible, setSoloAccesible] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  // Dictado por voz: lo que se dice se anade detras de lo que ya habia escrito
  const textoPrevioRef = useRef('');
  const voz = useReconocimientoVoz({
    onTexto: (dictado) => {
      const previo = textoPrevioRef.current;
      setPeticionTexto(previo ? `${previo} ${dictado}` : dictado);
    }
  });
  const { escuchando, parar: pararVoz } = voz;

  function alternarMicrofono() {
    if (voz.escuchando) {
      voz.parar();
    } else {
      textoPrevioRef.current = peticionTexto.trim();
      voz.empezar();
    }
  }

  // Apagar el microfono al cerrar el modal o salir del modo IA
  useEffect(() => {
    if ((!abierto || modo !== 'ia') && escuchando) pararVoz();
  }, [abierto, modo, escuchando, pararVoz]);

  if (!abierto) return null;

  // Ordenar alfabeticamente para facilitar la busqueda en los desplegables
  const espaciosOrdenados = [...espacios].sort((a, b) => a.nombre.localeCompare(b.nombre));

  function cambiarModo(nuevoModo) {
    setModo(nuevoModo);
    setError(null);
  }

  const manejarEnvio = async (evento) => {
    evento.preventDefault();
    setError(null);

    const textoLimpio = peticionTexto.trim();

    if (modo === 'normal' && (!idOrigen || !idDestino)) {
      setError('Debes seleccionar tanto el origen como el destino.');
      return;
    }

    if (modo === 'ia' && !textoLimpio && (!idOrigen || !idDestino)) {
      setError('Debes escribir una peticion en lenguaje natural o seleccionar origen y destino.');
      return;
    }

    setCargando(true);

    try {
      const endpoint = modo === 'normal' ? `${API_URL}/api/rutas/normal` : `${API_URL}/api/rutas/ia`;
      const payload =
        modo === 'normal'
          ? { idOrigen, idDestino, soloAccesible }
          : {
              peticionUsuario: textoLimpio,
              idOrigen: idOrigen || null,
              idDestino: idDestino || null,
              soloAccesible
            };

      const respuesta = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(datos.error || 'No se pudo calcular la ruta.');
      }

      onRutaCalculada(datos);
      onCerrar();
    } catch (err) {
      console.error('Error al calcular ruta:', err);
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-ruta"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--fondo-superficie)',
          border: '2px solid var(--borde-suave)',
          borderRadius: 'var(--radio-borde)',
          width: '100%',
          maxWidth: '560px',
          boxShadow: 'var(--sombra-panel)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px'
        }}
      >
        {/* Cabecera */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 id="titulo-modal-ruta" style={{ fontSize: '1.4rem', margin: 0, color: 'var(--texto-principal)' }}>
              Calcular Ruta
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--texto-secundario)' }}>
              Elige calculo directo por puntos o mediante lenguaje natural con IA
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar ventana de rutas"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--texto-atenuado)',
              fontSize: '1rem',
              cursor: 'pointer',
              padding: '6px'
            }}
          >
            Cerrar
          </button>
        </div>

        {/* Selector de modo: Ruta normal vs Ruta con IA */}
        <div
          role="tablist"
          aria-label="Modo de calculo de ruta"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
            backgroundColor: 'var(--fondo-principal)',
            padding: '4px',
            borderRadius: '10px',
            border: '1px solid var(--borde-suave)'
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'normal'}
            onClick={() => cambiarModo('normal')}
            style={{
              minHeight: '42px',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.95rem',
              backgroundColor: modo === 'normal' ? 'var(--color-primario)' : 'transparent',
              color: modo === 'normal' ? '#ffffff' : 'var(--texto-secundario)'
            }}
          >
            Ruta normal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'ia'}
            onClick={() => cambiarModo('ia')}
            style={{
              minHeight: '42px',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.95rem',
              backgroundColor: modo === 'ia' ? 'var(--color-primario)' : 'transparent',
              color: modo === 'ia' ? '#ffffff' : 'var(--texto-secundario)'
            }}
          >
            Ruta con IA
          </button>
        </div>

        {/* Mensaje de error */}
        {error && (
          <div
            role="alert"
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid var(--color-peligro)',
              color: '#fca5a5',
              padding: '12px',
              borderRadius: '8px',
              fontSize: '0.9rem'
            }}
          >
            Error: {error}
          </div>
        )}

        <form onSubmit={manejarEnvio} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Campo de lenguaje natural solo en modo IA */}
          {modo === 'ia' && (
            <div>
              <label htmlFor="peticion-ia" style={{ display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                Peticion en lenguaje natural (IA):
              </label>
              <div className="campo-con-microfono">
                <input
                  id="peticion-ia"
                  type="text"
                  placeholder={escuchando ? 'Escuchando... habla ahora' : 'Ej: Estoy en la entrada principal y quiero ir al aula A-04 sin escaleras'}
                  value={peticionTexto}
                  onChange={(e) => setPeticionTexto(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    minHeight: '44px',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid var(--borde-suave)',
                    backgroundColor: 'var(--fondo-principal)',
                    color: 'var(--texto-principal)',
                    fontSize: '0.95rem',
                    boxSizing: 'border-box'
                  }}
                />
                {voz.soportado && (
                  <button
                    type="button"
                    onClick={alternarMicrofono}
                    disabled={cargando}
                    className={`boton-microfono ${escuchando ? 'boton-microfono--activo' : ''}`}
                    aria-pressed={escuchando}
                    aria-label={escuchando ? 'Parar dictado por voz' : 'Dictar petición por voz'}
                    title={escuchando ? 'Parar dictado' : 'Dictar por voz'}
                  >
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="9" y="2" width="6" height="12" rx="3" />
                      <path d="M5 10v1a7 7 0 0 0 14 0v-1" />
                      <line x1="12" y1="18" x2="12" y2="22" />
                    </svg>
                  </button>
                )}
              </div>
              {escuchando && (
                <p role="status" style={{ margin: '6px 0 0', fontSize: '0.8rem', color: 'var(--texto-secundario)' }}>
                  Escuchando... pulsa el micrófono otra vez para parar.
                </p>
              )}
              {voz.errorVoz && (
                <p role="alert" style={{ margin: '6px 0 0', fontSize: '0.8rem', color: '#fca5a5' }}>
                  {voz.errorVoz}
                </p>
              )}
            </div>
          )}

          {/* Desplegables de origen y destino */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: modo === 'ia' ? '1fr 1fr' : '1fr',
              gap: '12px'
            }}
          >
            <div>
              <label htmlFor="select-origen" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: modo === 'ia' ? '0.9rem' : '1rem', color: modo === 'ia' ? 'var(--texto-secundario)' : 'var(--texto-principal)' }}>
                {modo === 'ia' ? 'Origen (opcional si usas texto):' : 'Punto de partida (Origen):'}
              </label>
              <select
                id="select-origen"
                value={idOrigen}
                onChange={(e) => setIdOrigen(e.target.value)}
                required={modo === 'normal'}
                style={{
                  width: '100%',
                  minHeight: '46px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--fondo-principal)',
                  color: 'var(--texto-principal)',
                  border: '1px solid var(--borde-suave)',
                  fontSize: '0.95rem'
                }}
              >
                <option value="">{modo === 'ia' ? 'Deduzcalo la IA' : '-- Selecciona origen --'}</option>
                {espaciosOrdenados.map((esp) => (
                  <option key={`orig-${esp.id}`} value={esp.id}>
                    {esp.nombre} ({esp.bloque ? `Bloque ${esp.bloque}` : ''} - Planta {esp.planta})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="select-destino" style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: modo === 'ia' ? '0.9rem' : '1rem', color: modo === 'ia' ? 'var(--texto-secundario)' : 'var(--texto-principal)' }}>
                {modo === 'ia' ? 'Destino (opcional si usas texto):' : 'Destino al que quieres ir:'}
              </label>
              <select
                id="select-destino"
                value={idDestino}
                onChange={(e) => setIdDestino(e.target.value)}
                required={modo === 'normal'}
                style={{
                  width: '100%',
                  minHeight: '46px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--fondo-principal)',
                  color: 'var(--texto-principal)',
                  border: '1px solid var(--borde-suave)',
                  fontSize: '0.95rem'
                }}
              >
                <option value="">{modo === 'ia' ? 'Deduzcalo la IA' : '-- Selecciona destino --'}</option>
                {espaciosOrdenados.map((esp) => (
                  <option key={`dest-${esp.id}`} value={esp.id}>
                    {esp.nombre} ({esp.bloque ? `Bloque ${esp.bloque}` : ''} - Planta {esp.planta})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Opcion de accesibilidad */}
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 12px',
              backgroundColor: 'var(--fondo-elevado)',
              borderRadius: '8px',
              cursor: 'pointer',
              userSelect: 'none',
              border: soloAccesible ? '1px solid var(--color-exito)' : '1px solid transparent'
            }}
          >
            <input
              type="checkbox"
              checked={soloAccesible}
              onChange={(e) => setSoloAccesible(e.target.checked)}
              style={{ width: '20px', height: '20px', cursor: 'pointer' }}
            />
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--texto-principal)' }}>
                Ruta accesible (Movilidad reducida)
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)' }}>
                Evita escaleras y pasos no adaptados utilizando ascensores y rampas
              </div>
            </div>
          </label>

          {/* Botones de accion */}
          <div style={{ display: 'flex', gap: '12px', marginTop: '4px' }}>
            <button
              type="button"
              onClick={onCerrar}
              disabled={cargando}
              style={{
                flex: 1,
                minHeight: '46px',
                backgroundColor: 'transparent',
                border: '1px solid var(--borde-suave)',
                color: 'var(--texto-secundario)',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={cargando}
              className="boton-primario"
              style={{
                flex: 2,
                minHeight: '46px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                fontWeight: 700
              }}
            >
              {cargando
                ? (modo === 'ia' ? 'Consultando con IA...' : 'Calculando ruta...')
                : (modo === 'ia' ? 'Calcular Ruta con IA' : 'Calcular Ruta')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
