import { Router } from 'express';
import { pool } from '../db/conexion.js';
import { verificarToken, soloAdmin } from '../middleware/autenticacion.js';

const router = Router();

const ESTADOS_VALIDOS = ['activa', 'resuelta'];
const TIPOS_VERTICALES = ['ascensor', 'escalera'];

// Codigo de error de PostgreSQL al violar un indice UNIQUE
const ERROR_DUPLICADO = '23505';
const MENSAJE_DUPLICADO =
  'Este espacio (o su ascensor/escalera en la otra planta) ya tiene una incidencia activa registrada.';

// ---------------------------------------------------------------------------
// Funciones auxiliares
// ---------------------------------------------------------------------------

// Devuelve los ids de los espacios afectados por una incidencia en "espacio".
// Si es ascensor o escalera, afecta a todas las plantas de ese bloque.
async function obtenerEspaciosAfectados(cliente, espacio) {
  if (!TIPOS_VERTICALES.includes(espacio.tipo)) return [espacio.id];

  const { rows } = await cliente.query(
    'SELECT id FROM espacios WHERE bloque = $1 AND tipo = $2;',
    [espacio.bloque, espacio.tipo]
  );
  return rows.map((e) => e.id);
}

// Busca una incidencia y sus "gemelas" (la copia en la otra planta si es ascensor/escalera).
// Las gemelas se crean a la vez, asi que comparten estado y fecha (margen de 5 s para datos antiguos).
async function obtenerGrupoIncidencia(cliente, id) {
  const { rows } = await cliente.query(
    `SELECT i.*, e.bloque, e.tipo AS tipo_espacio
     FROM incidencias i
     JOIN espacios e ON i.id_espacio = e.id
     WHERE i.id = $1;`,
    [id]
  );
  if (rows.length === 0) return null;

  const incidencia = rows[0];
  const espaciosAfectados = await obtenerEspaciosAfectados(cliente, {
    id: incidencia.id_espacio,
    bloque: incidencia.bloque,
    tipo: incidencia.tipo_espacio
  });

  const { rows: grupo } = await cliente.query(
    `SELECT g.id
     FROM incidencias g, incidencias ref
     WHERE ref.id = $2
       AND g.id_espacio = ANY($1)
       AND g.estado = ref.estado
       AND g.fecha_incidencia BETWEEN ref.fecha_incidencia - INTERVAL '5 seconds'
                                  AND ref.fecha_incidencia + INTERVAL '5 seconds';`,
    [espaciosAfectados, incidencia.id]
  );

  return { incidencia, espaciosAfectados, idsGrupo: grupo.map((g) => g.id) };
}

// Ejecuta "trabajo" dentro de una transaccion (todo o nada)
async function enTransaccion(trabajo) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await trabajo(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

// Error con codigo HTTP para cortar una transaccion y responder al cliente
class ErrorHttp extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

function responderError(res, error, mensajeGenerico) {
  if (error instanceof ErrorHttp) {
    return res.status(error.estado).json({ error: error.message });
  }
  if (error.code === ERROR_DUPLICADO) {
    return res.status(409).json({ error: MENSAJE_DUPLICADO });
  }
  console.error(mensajeGenerico, error);
  return res.status(500).json({ error: mensajeGenerico });
}

// ---------------------------------------------------------------------------
// Rutas publicas (quiosco)
// ---------------------------------------------------------------------------

// Obtener los tipos de incidencia para el selector
router.get('/tipos', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, nombre, descripcion, color FROM tipos_incidencia ORDER BY nombre ASC;');
    res.json(rows);
  } catch (error) {
    console.error('Error al obtener los tipos de incidencia:', error);
    res.status(500).json({ error: 'Error al consultar tipos de incidencia' });
  }
});

// Listar incidencias (por defecto las activas). ?estado=activa|resuelta|todas
router.get('/', async (req, res) => {
  const { estado = 'activa' } = req.query;

  try {
    let consulta = `
      SELECT
        i.id,
        i.id_espacio,
        e.nombre AS nombre_espacio,
        e.bloque,
        e.planta,
        e.coord_x,
        e.coord_y,
        i.tipo,
        ti.nombre AS nombre_tipo,
        ti.color AS color_tipo,
        i.descripcion,
        i.estado,
        i.fecha_incidencia
      FROM incidencias i
      JOIN espacios e ON i.id_espacio = e.id
      LEFT JOIN tipos_incidencia ti ON i.tipo = ti.id
    `;

    const params = [];
    if (estado !== 'todas') {
      consulta += ' WHERE i.estado = $1';
      params.push(estado);
    }
    consulta += ' ORDER BY i.fecha_incidencia DESC;';

    const { rows } = await pool.query(consulta, params);
    res.json(rows);
  } catch (error) {
    console.error('Error al listar incidencias:', error);
    res.status(500).json({ error: 'Error al consultar incidencias' });
  }
});

// Registrar nueva incidencia (la usan los alumnos desde el quiosco y el admin)
router.post('/', async (req, res) => {
  const { id_espacio, tipo, descripcion = '' } = req.body || {};

  if (!id_espacio || !tipo) {
    return res.status(400).json({ error: 'Falta indicar el espacio y el tipo de incidencia' });
  }

  try {
    const creadas = await enTransaccion(async (cliente) => {
      const [espacioRes, tipoRes] = await Promise.all([
        cliente.query('SELECT id, bloque, planta, tipo FROM espacios WHERE id = $1;', [id_espacio]),
        cliente.query('SELECT id FROM tipos_incidencia WHERE id = $1;', [tipo])
      ]);

      if (espacioRes.rows.length === 0) throw new ErrorHttp(404, 'El espacio indicado no existe');
      if (tipoRes.rows.length === 0) throw new ErrorHttp(400, 'El tipo de incidencia no es valido');

      const espaciosAfectados = await obtenerEspaciosAfectados(cliente, espacioRes.rows[0]);

      const { rows: activas } = await cliente.query(
        "SELECT id FROM incidencias WHERE id_espacio = ANY($1) AND estado = 'activa';",
        [espaciosAfectados]
      );
      if (activas.length > 0) throw new ErrorHttp(409, MENSAJE_DUPLICADO);

      // Una incidencia por planta si es ascensor/escalera (misma transaccion = misma fecha)
      const insertadas = [];
      for (const idEsp of espaciosAfectados) {
        const { rows } = await cliente.query(
          "INSERT INTO incidencias (id_espacio, tipo, descripcion, estado) VALUES ($1, $2, $3, 'activa') RETURNING *;",
          [idEsp, tipo, descripcion]
        );
        insertadas.push(rows[0]);
      }
      return insertadas;
    });

    res.status(201).json({
      mensaje: 'Incidencia guardada con exito',
      total_afectados: creadas.length,
      incidencias: creadas
    });
  } catch (error) {
    responderError(res, error, 'Error al registrar la incidencia');
  }
});

// ---------------------------------------------------------------------------
// Rutas de administracion (requieren token de admin)
// ---------------------------------------------------------------------------

// Editar tipo, descripcion y/o estado de una incidencia (y de su gemela)
router.put('/:id', verificarToken, soloAdmin, async (req, res) => {
  const { id } = req.params;
  const { tipo, descripcion, estado } = req.body || {};

  if (estado !== undefined && !ESTADOS_VALIDOS.includes(estado)) {
    return res.status(400).json({ error: 'El estado debe ser "activa" o "resuelta"' });
  }

  try {
    const actualizadas = await enTransaccion(async (cliente) => {
      const grupo = await obtenerGrupoIncidencia(cliente, id);
      if (!grupo) throw new ErrorHttp(404, 'Incidencia no encontrada');

      if (tipo !== undefined) {
        const { rows } = await cliente.query('SELECT id FROM tipos_incidencia WHERE id = $1;', [tipo]);
        if (rows.length === 0) throw new ErrorHttp(400, 'El tipo de incidencia no es valido');
      }

      // Al reabrir, comprobar que no haya otra activa en esos espacios
      if (estado === 'activa' && grupo.incidencia.estado !== 'activa') {
        const { rows } = await cliente.query(
          "SELECT id FROM incidencias WHERE id_espacio = ANY($1) AND estado = 'activa' AND NOT (id = ANY($2));",
          [grupo.espaciosAfectados, grupo.idsGrupo]
        );
        if (rows.length > 0) throw new ErrorHttp(409, MENSAJE_DUPLICADO);
      }

      // COALESCE: si un campo no se envia, se mantiene el valor actual
      const { rows } = await cliente.query(
        `UPDATE incidencias
         SET tipo = COALESCE($2, tipo),
             descripcion = COALESCE($3, descripcion),
             estado = COALESCE($4, estado)
         WHERE id = ANY($1)
         RETURNING *;`,
        [grupo.idsGrupo, tipo ?? null, descripcion ?? null, estado ?? null]
      );
      return rows;
    });

    res.json({ mensaje: 'Incidencia actualizada', total_afectados: actualizadas.length, incidencias: actualizadas });
  } catch (error) {
    responderError(res, error, 'Error al actualizar la incidencia');
  }
});

// Marcar incidencia como resuelta
router.patch('/:id/resolver', verificarToken, soloAdmin, async (req, res) => {
  const { id } = req.params;

  try {
    const { rows: incActual } = await pool.query(
      `SELECT i.id, i.id_espacio, e.bloque, e.tipo AS tipo_espacio
       FROM incidencias i
       JOIN espacios e ON i.id_espacio = e.id
       WHERE i.id = $1;`,
      [id]
    );

    if (incActual.length === 0) {
      return res.status(404).json({ error: 'Incidencia no encontrada' });
    }

    const { id_espacio, bloque, tipo_espacio } = incActual[0];
    const espaciosAfectados = await obtenerEspaciosAfectados(pool, { id: id_espacio, bloque, tipo: tipo_espacio });

    // Si es ascensor o escalera se resuelven todas las plantas
    await pool.query(
      "UPDATE incidencias SET estado = 'resuelta' WHERE estado = 'activa' AND (id = $1 OR id_espacio = ANY($2));",
      [id, espaciosAfectados]
    );

    res.json({ mensaje: 'Incidencia marcada como resuelta' });
  } catch (error) {
    responderError(res, error, 'Error al resolver la incidencia');
  }
});

// Borrar una incidencia (y su gemela si es ascensor/escalera)
router.delete('/:id', verificarToken, soloAdmin, async (req, res) => {
  const { id } = req.params;

  try {
    const borradas = await enTransaccion(async (cliente) => {
      const grupo = await obtenerGrupoIncidencia(cliente, id);
      if (!grupo) throw new ErrorHttp(404, 'Incidencia no encontrada');

      const { rowCount } = await cliente.query('DELETE FROM incidencias WHERE id = ANY($1);', [grupo.idsGrupo]);
      return rowCount;
    });

    res.json({ mensaje: 'Incidencia eliminada', total_afectados: borradas });
  } catch (error) {
    responderError(res, error, 'Error al eliminar la incidencia');
  }
});

export default router;
