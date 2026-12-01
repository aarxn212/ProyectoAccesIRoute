// Logo + nombre de la app para la barra superior (mapa y panel de admin)
export default function MarcaApp({ etiqueta }) {
  return (
    <div className="marca-app">
      <span className="marca-logo" aria-hidden="true">
        {/* Chincheta de mapa */}
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21s-6-5.5-6-11a6 6 0 1 1 12 0c0 5.5-6 11-6 11z" />
          <circle cx="12" cy="10" r="2.2" />
        </svg>
      </span>
      <div className="marca-textos">
        <span className="marca-nombre">
          Accessi<span className="marca-acento">Route</span>
        </span>
        {etiqueta && <span className="marca-badge">{etiqueta}</span>}
      </div>
    </div>
  );
}
