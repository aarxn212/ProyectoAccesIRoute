import jwt from 'jsonwebtoken';

// Comprueba que la peticion lleva un token JWT valido en la cabecera Authorization
export function verificarToken(req, res, next) {
  const cabecera = req.headers.authorization || '';
  const [esquema, token] = cabecera.split(' ');

  if (esquema !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Necesitas iniciar sesion' });
  }

  try {
    const datos = jwt.verify(token, process.env.JWT_SECRET);
    req.usuario = { id: datos.id, nombre_usuario: datos.nombre_usuario, rol: datos.rol };
    next();
  } catch {
    return res.status(401).json({ error: 'Sesion caducada o no valida' });
  }
}

// Solo deja pasar a usuarios con rol admin (usar despues de verificarToken)
export function soloAdmin(req, res, next) {
  if (req.usuario?.rol !== 'admin') {
    return res.status(403).json({ error: 'No tienes permisos de administrador' });
  }
  next();
}
