import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexto/AuthContext';

export default function PaginaLogin() {
  const { login, esAdmin, cargando } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const destino = ubicacion.state?.desde || '/admin';

  const [nombreUsuario, setNombreUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Si ya hay sesion de admin, no tiene sentido mostrar el login
  if (!cargando && esAdmin) return <Navigate to={destino} replace />;

  async function enviar(evento) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const usuario = await login(nombreUsuario.trim(), password);
      if (usuario.rol !== 'admin') {
        setError('Este usuario no tiene permisos de administrador');
        return;
      }
      navegar(destino, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="pantalla-centrada">
      <form className="tarjeta-login formulario" onSubmit={enviar} noValidate>
        <div>
          <h1 className="titulo-panel">Acceso de administración</h1>
          <p className="texto-ayuda">Solo personal autorizado del centro.</p>
        </div>

        <label className="campo">
          <span>Usuario</span>
          <input
            type="text"
            autoComplete="username"
            autoFocus
            required
            value={nombreUsuario}
            onChange={(e) => setNombreUsuario(e.target.value)}
          />
        </label>

        <label className="campo">
          <span>Contraseña</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && <p className="mensaje-error" role="alert">{error}</p>}

        <button
          type="submit"
          className="boton-tactil boton-primario"
          disabled={enviando || !nombreUsuario || !password}
        >
          {enviando ? 'Entrando...' : 'Entrar'}
        </button>

        <Link to="/" className="enlace-volver">← Volver al mapa</Link>
      </form>
    </div>
  );
}
