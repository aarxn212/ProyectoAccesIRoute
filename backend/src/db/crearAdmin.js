import bcrypt from 'bcryptjs';
import { pool } from './conexion.js';

// Crea (o actualiza la contraseña de) el usuario administrador a partir del .env
async function crearAdmin() {
  const usuario = process.env.ADMIN_USUARIO;
  const password = process.env.ADMIN_PASSWORD;

  if (!usuario || !password) {
    console.error('Faltan ADMIN_USUARIO y/o ADMIN_PASSWORD en el archivo .env');
    process.exit(1);
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO usuarios (nombre_usuario, password_hash, rol)
       VALUES ($1, $2, 'admin')
       ON CONFLICT (nombre_usuario)
       DO UPDATE SET password_hash = EXCLUDED.password_hash, rol = 'admin';`,
      [usuario, hash]
    );
    console.log(`Usuario administrador "${usuario}" listo.`);
  } catch (error) {
    console.error('Error al crear el usuario administrador:', error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

crearAdmin();
