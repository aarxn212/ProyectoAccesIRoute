import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db/conexion.js';
import { verificarToken } from '../middleware/autenticacion.js';

const router = Router();

// Iniciar sesion: devuelve un token JWT si las credenciales son correctas
router.post('/login', async (req, res) => {
  const { nombre_usuario, password } = req.body || {};

  if (!nombre_usuario || !password) {
    return res.status(400).json({ error: 'Introduce usuario y contraseña' });
  }

  try {
    const { rows } = await pool.query(
      'SELECT id, nombre_usuario, password_hash, rol FROM usuarios WHERE nombre_usuario = $1;',
      [nombre_usuario]
    );

    const usuario = rows[0];
    const correcto = usuario && (await bcrypt.compare(password, usuario.password_hash));

    // Mismo mensaje si falla el usuario o la contraseña, para no dar pistas
    if (!correcto) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }

    const datos = { id: usuario.id, nombre_usuario: usuario.nombre_usuario, rol: usuario.rol };
    const token = jwt.sign(datos, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRA || '2h'
    });

    res.json({ token, usuario: datos });
  } catch (error) {
    console.error('Error en el login:', error);
    res.status(500).json({ error: 'Error al iniciar sesion' });
  }
});

// Devuelve el usuario del token (sirve para comprobar si la sesion sigue viva)
router.get('/yo', verificarToken, (req, res) => {
  res.json(req.usuario);
});

export default router;
