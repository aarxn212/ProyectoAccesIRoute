import { API_URL } from '../config';

// Error que guarda el codigo HTTP para poder reaccionar a 401/403/409...
export class ErrorApi extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

// fetch contra la API: añade JSON, el token (si hay) y lanza ErrorApi si la respuesta no es OK
export async function peticion(ruta, { token, metodo = 'GET', cuerpo } = {}) {
  const opciones = { method: metodo, headers: {} };
  if (token) opciones.headers.Authorization = `Bearer ${token}`;
  if (cuerpo !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }

  const respuesta = await fetch(`${API_URL}${ruta}`, opciones);

  const datos = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    throw new ErrorApi(respuesta.status, datos.error || 'Error de comunicacion con el servidor');
  }
  return datos;
}
