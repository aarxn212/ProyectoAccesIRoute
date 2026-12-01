// Endpoints para el calculo de rutas normales (BFS) y rutas asistidas por IA
import { Router } from 'express';
import { calcularRutaConIA, calcularRutaNormal } from '../servicios/iaRutas.js';

const enrutador = Router();

// POST /api/rutas/normal - Calculo determinista de la ruta mas corta mediante BFS
enrutador.post('/normal', async (peticion, respuesta) => {
  const { idOrigen = null, idDestino = null, soloAccesible = false } = peticion.body;

  if (!idOrigen || !idDestino) {
    return respuesta.status(400).json({
      error: 'Debes seleccionar un espacio de origen y uno de destino.'
    });
  }

  try {
    const resultado = await calcularRutaNormal({
      idOrigen,
      idDestino,
      soloAccesible: Boolean(soloAccesible)
    });
    return respuesta.json(resultado);
  } catch (error) {
    console.error('Error al calcular ruta normal:', error.message);
    return respuesta.status(400).json({
      error: error.message || 'No se pudo calcular la ruta.'
    });
  }
});

// POST /api/rutas/ia - Calculo de ruta en lenguaje natural asistido por Gemini IA
enrutador.post('/ia', async (peticion, respuesta) => {
  const { peticionUsuario = '', idOrigen = null, idDestino = null, soloAccesible = false } = peticion.body;

  if (!peticionUsuario && (!idOrigen || !idDestino)) {
    return respuesta.status(400).json({
      error: 'Debes escribir una peticion en lenguaje natural o seleccionar origen y destino.'
    });
  }

  try {
    const resultado = await calcularRutaConIA({
      peticionUsuario,
      idOrigenForzado: idOrigen || null,
      idDestinoForzado: idDestino || null,
      soloAccesible: Boolean(soloAccesible)
    });
    return respuesta.json(resultado);
  } catch (error) {
    console.error('Error al calcular ruta con IA:', error.message);
    return respuesta.status(400).json({
      error: error.message || 'Error al procesar la ruta con IA.'
    });
  }
});

// POST /api/rutas/consultar - Endpoint unificado compatible con ambos modos
enrutador.post('/consultar', async (peticion, respuesta) => {
  const { modo = 'auto', peticionUsuario = '', idOrigen = null, idDestino = null, soloAccesible = false } = peticion.body;

  try {
    const usarNormal = modo === 'normal' || (modo === 'auto' && !peticionUsuario && idOrigen && idDestino);

    if (usarNormal) {
      const resultado = await calcularRutaNormal({
        idOrigen,
        idDestino,
        soloAccesible: Boolean(soloAccesible)
      });
      return respuesta.json(resultado);
    }

    if (!peticionUsuario && (!idOrigen || !idDestino)) {
      return respuesta.status(400).json({
        error: 'Debes indicar una peticion en lenguaje natural o seleccionar el origen y el destino.'
      });
    }

    const resultado = await calcularRutaConIA({
      peticionUsuario,
      idOrigenForzado: idOrigen || null,
      idDestinoForzado: idDestino || null,
      soloAccesible: Boolean(soloAccesible)
    });
    return respuesta.json(resultado);
  } catch (error) {
    console.error('Error al procesar la ruta:', error.message);
    return respuesta.status(400).json({
      error: error.message || 'Error al calcular la ruta.'
    });
  }
});

export default enrutador;
