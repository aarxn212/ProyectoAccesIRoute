import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { peticion } from '../servicios/api';

const AuthContext = createContext(null);

// sessionStorage: la sesion se pierde al cerrar el navegador (importante en un quiosco)
const CLAVE_TOKEN = 'accessiroute_token';
const CLAVE_USUARIO = 'accessiroute_usuario';

function leerUsuarioGuardado() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_USUARIO));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(CLAVE_TOKEN));
  const [usuario, setUsuario] = useState(leerUsuarioGuardado);
  // Si hay un token guardado, hay que comprobar que sigue siendo valido antes de fiarse
  const [cargando, setCargando] = useState(() => Boolean(sessionStorage.getItem(CLAVE_TOKEN)));

  const logout = useCallback(() => {
    sessionStorage.removeItem(CLAVE_TOKEN);
    sessionStorage.removeItem(CLAVE_USUARIO);
    setToken(null);
    setUsuario(null);
  }, []);

  const login = useCallback(async (nombre_usuario, password) => {
    const datos = await peticion('/api/auth/login', {
      metodo: 'POST',
      cuerpo: { nombre_usuario, password }
    });
    sessionStorage.setItem(CLAVE_TOKEN, datos.token);
    sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify(datos.usuario));
    setToken(datos.token);
    setUsuario(datos.usuario);
    return datos.usuario;
  }, []);

  // Peticion autenticada: si el token ha caducado o no es admin, se cierra la sesion
  const peticionAdmin = useCallback(
    async (ruta, opciones = {}) => {
      try {
        return await peticion(ruta, { ...opciones, token });
      } catch (error) {
        if (error.estado === 401 || error.estado === 403) logout();
        throw error;
      }
    },
    [token, logout]
  );

  // Al arrancar, validar el token guardado contra el backend
  useEffect(() => {
    const tokenGuardado = sessionStorage.getItem(CLAVE_TOKEN);
    if (!tokenGuardado) return;

    peticion('/api/auth/yo', { token: tokenGuardado })
      .then((datos) => setUsuario(datos))
      .catch(() => logout())
      .finally(() => setCargando(false));
  }, [logout]);

  const valor = useMemo(
    () => ({ usuario, token, cargando, login, logout, peticionAdmin, esAdmin: usuario?.rol === 'admin' }),
    [usuario, token, cargando, login, logout, peticionAdmin]
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return contexto;
}
