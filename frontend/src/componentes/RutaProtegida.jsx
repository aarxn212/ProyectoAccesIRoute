import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexto/AuthContext';

// Solo deja ver "children" a un usuario con rol admin; si no, manda al login
export default function RutaProtegida({ children }) {
  const { cargando, esAdmin } = useAuth();
  const ubicacion = useLocation();

  if (cargando) {
    return <div className="pantalla-centrada">Comprobando sesión...</div>;
  }

  if (!esAdmin) {
    return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
  }

  return children;
}
