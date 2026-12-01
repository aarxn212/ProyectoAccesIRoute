// Servicio de generacion y optimizacion de rutas accesibles con Gemini IA y grafo del centro
import { GoogleGenAI, Type } from '@google/genai';
import { pool } from '../db/conexion.js';
import dotenv from 'dotenv';

dotenv.config();

const esquemaRespuestaRuta = {
  type: Type.OBJECT,
  properties: {
    origen: {
      type: Type.STRING,
      description: 'Identificador del espacio origen de la lista proporcionada'
    },
    destino: {
      type: Type.STRING,
      description: 'Identificador del espacio destino de la lista proporcionada'
    },
    ruta: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Secuencia ordenada exacta de identificadores de espacios que forman el camino paso a paso desde el origen hasta el destino'
    },
    barreras_evitadas: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Espacios o conexiones con barreras o incidencias que se han evitado activamente'
    },
    motivo: {
      type: Type.STRING,
      description: 'Explicacion accesible y clara sobre el recorrido seleccionado'
    }
  },
  required: ['origen', 'destino', 'ruta', 'barreras_evitadas', 'motivo']
};

// Algoritmo de busqueda determinista sobre el grafo para respaldo o validacion
export function calcularRutaGrafo({ idOrigen, idDestino, soloAccesible, espacios, conexiones, bloqueados }) {
  const mapaEspacios = new Map(espacios.map((e) => [e.id, e]));

  if (!mapaEspacios.has(idOrigen) || !mapaEspacios.has(idDestino)) {
    return null;
  }

  if (idOrigen === idDestino) {
    return {
      origen: idOrigen,
      destino: idDestino,
      ruta: [idOrigen],
      barreras_evitadas: [],
      motivo: 'El origen y el destino corresponden al mismo espacio.'
    };
  }

  const adyacencias = new Map();
  for (const esp of espacios) {
    adyacencias.set(esp.id, []);
  }
  for (const c of conexiones) {
    if (adyacencias.has(c.id_espacio_origen)) {
      adyacencias.get(c.id_espacio_origen).push(c);
    }
  }

  const cola = [[idOrigen]];
  const visitados = new Set([idOrigen]);
  const barrerasEvitadas = new Set();
  let caminoEncontrado = null;

  while (cola.length > 0) {
    const camino = cola.shift();
    const actual = camino[camino.length - 1];

    if (actual === idDestino) {
      caminoEncontrado = camino;
      break;
    }

    const salidas = adyacencias.get(actual) || [];
    for (const conexion of salidas) {
      const destino = conexion.id_espacio_destino;
      const objDestino = mapaEspacios.get(destino);

      if (soloAccesible) {
        if (!conexion.es_accesible) {
          barrerasEvitadas.add(`Tramo inaccesible (${conexion.tipo_conexion})`);
          continue;
        }
        if (objDestino && !objDestino.es_accesible) {
          barrerasEvitadas.add(`Espacio no accesible: ${objDestino.nombre}`);
          continue;
        }
      }

      if (bloqueados.has(destino)) {
        barrerasEvitadas.add(`Incidencia activa en: ${objDestino ? objDestino.nombre : destino}`);
        continue;
      }

      if (!visitados.has(destino)) {
        visitados.add(destino);
        cola.push([...camino, destino]);
      }
    }
  }

  if (!caminoEncontrado) {
    return null;
  }

  const nombreOrigen = mapaEspacios.get(idOrigen)?.nombre || idOrigen;
  const nombreDestino = mapaEspacios.get(idDestino)?.nombre || idDestino;

  return {
    origen: idOrigen,
    destino: idDestino,
    ruta: caminoEncontrado,
    barreras_evitadas: Array.from(barrerasEvitadas),
    motivo: soloAccesible
      ? `Ruta accesible adaptada sin barreras arquitectonicas desde ${nombreOrigen} hasta ${nombreDestino} (${caminoEncontrado.length} tramos).`
      : `Ruta optima calculada desde ${nombreOrigen} hasta ${nombreDestino} (${caminoEncontrado.length} tramos).`
  };
}

// Deduce origen o destino a partir del texto cuando no vienen explicitos
function deducirEspaciosPorTexto(texto, espacios) {
  if (!texto || typeof texto !== 'string') return { origen: null, destino: null };

  const normalizar = (str) =>
    str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const t = normalizar(texto);
  const ignoradas = new Set(['bloque', 'planta', 'general', 'del', 'los', 'las', 'una', 'para', 'hacia', 'desde', 'hasta']);
  const candidatos = [];

  for (const esp of espacios) {
    const idNorm = normalizar(esp.id);
    const nomNorm = normalizar(esp.nombre);
    const palabras = nomNorm
      .split(/[\s\/\(\),-]+/)
      .filter((p) => p.length >= 2 && !ignoradas.has(p));

    let score = 0;
    let primerIndice = -1;

    if (t.includes(idNorm)) {
      score += 15;
      primerIndice = t.indexOf(idNorm);
    } else if (t.includes(nomNorm)) {
      score += 10;
      primerIndice = t.indexOf(nomNorm);
    } else {
      for (const p of palabras) {
        const idx = t.indexOf(p);
        if (idx !== -1) {
          score += (/\d/.test(p) ? 5 : 2);
          if (primerIndice === -1 || idx < primerIndice) primerIndice = idx;
        }
      }
    }

    if (score >= 2 && primerIndice !== -1) {
      candidatos.push({ id: esp.id, score, idx: primerIndice });
    }
  }

  // Agrupamos candidatos por posicion aproximada en el texto y seleccionamos el mejor puntuado de cada grupo
  const grupos = [];
  for (const c of candidatos) {
    let grupo = grupos.find((g) => Math.abs(g.idx - c.idx) <= 10);
    if (!grupo) {
      grupos.push({ idx: c.idx, mejor: c });
    } else if (c.score > grupo.mejor.score) {
      grupo.mejor = c;
    }
  }

  grupos.sort((a, b) => a.idx - b.idx);

  let origen = null;
  let destino = null;

  if (grupos.length === 1) {
    destino = grupos[0].mejor.id;
  } else if (grupos.length >= 2) {
    origen = grupos[0].mejor.id;
    destino = grupos[1].mejor.id;
  }

  return { origen, destino };
}

// Valida que la ruta generada por la IA no tenga alucinaciones y respete las conexiones
function validarRutaGrafo(ruta, conexiones, bloqueados, soloAccesible, mapaEspacios) {
  if (!Array.isArray(ruta) || ruta.length === 0) return false;

  const setConexiones = new Set(
    conexiones.map((c) => `${c.id_espacio_origen}->${c.id_espacio_destino}`)
  );
  const mapaConexion = new Map(
    conexiones.map((c) => [`${c.id_espacio_origen}->${c.id_espacio_destino}`, c])
  );

  for (let i = 0; i < ruta.length; i++) {
    const nodo = ruta[i];
    if (!mapaEspacios.has(nodo)) return false;
    if (bloqueados.has(nodo)) return false;

    if (i > 0) {
      const previo = ruta[i - 1];
      const clave = `${previo}->${nodo}`;
      if (!setConexiones.has(clave)) return false;

      const con = mapaConexion.get(clave);
      if (soloAccesible && con && !con.es_accesible) return false;
    }
  }

  return true;
}

// Obtiene espacios, conexiones e incidencias activas desde PostgreSQL
async function obtenerDatosGrafo() {
  const [resEspacios, resConexiones, resIncidencias] = await Promise.all([
    pool.query('SELECT id, nombre, bloque, planta, tipo, es_accesible FROM espacios ORDER BY id ASC;'),
    pool.query('SELECT id_espacio_origen, id_espacio_destino, tipo_conexion, es_accesible FROM conexiones;'),
    pool.query("SELECT id_espacio, tipo, descripcion FROM incidencias WHERE estado = 'activa';")
  ]);

  const espacios = resEspacios.rows;
  const conexiones = resConexiones.rows;
  const incidenciasActivas = resIncidencias.rows;

  return {
    espacios,
    conexiones,
    incidenciasActivas,
    bloqueados: new Set(incidenciasActivas.map((i) => i.id_espacio)),
    mapaEspacios: new Map(espacios.map((e) => [e.id, e]))
  };
}

// Calcula una ruta normal determinista (BFS) entre dos espacios concretos
export async function calcularRutaNormal({ idOrigen, idDestino, soloAccesible = false }) {
  if (!idOrigen || !idDestino) {
    throw new Error('Debes seleccionar un espacio de origen y uno de destino.');
  }

  const { espacios, conexiones, bloqueados, mapaEspacios } = await obtenerDatosGrafo();

  if (!mapaEspacios.has(idOrigen)) {
    throw new Error(`El origen (${idOrigen}) no existe en la base de datos.`);
  }
  if (!mapaEspacios.has(idDestino)) {
    throw new Error(`El destino (${idDestino}) no existe en la base de datos.`);
  }
  if (bloqueados.has(idOrigen)) {
    throw new Error(`El origen "${mapaEspacios.get(idOrigen).nombre}" tiene una incidencia activa reportada.`);
  }
  if (bloqueados.has(idDestino)) {
    throw new Error(`El destino "${mapaEspacios.get(idDestino).nombre}" tiene una incidencia activa reportada.`);
  }

  const resultado = calcularRutaGrafo({
    idOrigen,
    idDestino,
    soloAccesible,
    espacios,
    conexiones,
    bloqueados
  });

  if (!resultado) {
    throw new Error(
      soloAccesible
        ? 'No se ha encontrado un camino accesible sin escaleras ni incidencias hacia ese destino.'
        : 'No se ha encontrado un camino disponible entre el origen y el destino.'
    );
  }

  return {
    ...resultado,
    fuente: 'bfs'
  };
}

export async function calcularRutaConIA({ peticionUsuario = '', idOrigenForzado = null, idDestinoForzado = null, soloAccesible = false }) {
  const { espacios, conexiones, incidenciasActivas, bloqueados, mapaEspacios } = await obtenerDatosGrafo();

  const claveApi = process.env.GEMINI_API_KEY;
  const tieneClaveValida = Boolean(claveApi && claveApi !== 'tu_api_key_de_gemini' && claveApi.startsWith('AIzaSy'));

  let origenFinal = idOrigenForzado;
  let destinoFinal = idDestinoForzado;

  // Si no se proporciono la clave o si la peticion es directa, intentamos IA si hay credenciales
  if (tieneClaveValida) {
    try {
      const clienteGemini = new GoogleGenAI({ apiKey: claveApi });
      const textoIncidencias = incidenciasActivas
        .map((inc) => `${inc.id_espacio} (${inc.tipo}: ${inc.descripcion || 'bloqueado'})`)
        .join(', ');

      const instrucciones = `
Eres el motor de navegación accesible del centro educativo para la aplicación "AccessiRoute".
Tu misión es interpretar la petición del usuario y devolver una RUTA VÁLIDA paso a paso utilizando EXCLUSIVAMENTE los nodos y conexiones suministrados abajo.

REGLAS DE NAVEGACIÓN:
1. Utiliza ÚNICAMENTE los identificadores de espacio (IDs) existentes en la lista de ESPACIOS.
2. Cada paso contiguo en el array "ruta" DEBE corresponder a una conexión real en CONEXIONES.
3. Si soloAccesible es true o el usuario menciona movilidad reducida, silla de ruedas o sin escaleras:
   - PROHIBIDO usar conexiones con es_accesible: false (escaleras).
   - Utiliza ascensores para cambiar de planta.
4. INCIDENCIAS ACTIVAS BLOQUEADAS:
   - No transites por los siguientes espacios: [${textoIncidencias || 'Ninguna'}].
5. Si idOrigen o idDestino vienen especificados, respétalos. Si vienen vacíos, dedúcelos del texto.

DATOS:
ESPACIOS:
${JSON.stringify(espacios.map((e) => ({ id: e.id, nombre: e.nombre, bloque: e.bloque, planta: e.planta, tipo: e.tipo })))}

CONEXIONES:
${JSON.stringify(conexiones)}

PETICIÓN DEL USUARIO:
"${peticionUsuario}"
${idOrigenForzado ? `Origen fijado: ${idOrigenForzado}` : ''}
${idDestinoForzado ? `Destino fijado: ${idDestinoForzado}` : ''}
${soloAccesible ? 'Requisito: Movilidad reducida estricta.' : ''}
`;

      const modelos = [
        process.env.GEMINI_MODEL || 'gemini-3.8-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite'
      ];

      for (const modelo of modelos) {
        try {
          const respuesta = await clienteGemini.models.generateContent({
            model: modelo,
            contents: instrucciones,
            config: {
              responseMimeType: 'application/json',
              responseSchema: esquemaRespuestaRuta,
              temperature: 0.1
            }
          });

          const resultadoIA = JSON.parse(respuesta.text);

          // Validar que la ruta devuelta por la IA sea topológicamente consistente con el grafo
          const rutaValida = validarRutaGrafo(
            resultadoIA.ruta,
            conexiones,
            bloqueados,
            soloAccesible,
            mapaEspacios
          );

          if (rutaValida) {
            return {
              origen: resultadoIA.origen,
              destino: resultadoIA.destino,
              ruta: resultadoIA.ruta,
              barreras_evitadas: resultadoIA.barreras_evitadas || [],
              motivo: resultadoIA.motivo,
              fuente: 'ia'
            };
          } else {
            console.warn('La ruta de la IA presentaba discrepancias con el grafo; recalculando con BFS manteniendo la interpretacion.');
            origenFinal = resultadoIA.origen || origenFinal;
            destinoFinal = resultadoIA.destino || destinoFinal;
            break;
          }
        } catch (errorModelo) {
          console.warn(`Aviso: Error con modelo ${modelo}: ${errorModelo.message}`);
        }
      }
    } catch (errorGeneralIA) {
      console.warn('Fallo en la llamada al servicio de IA:', errorGeneralIA.message);
    }
  }

  // Respaldo determinista / Procesamiento de lenguaje natural local si no hay IA disponible o si fallo
  if (!origenFinal || !destinoFinal) {
    const deducidos = deducirEspaciosPorTexto(peticionUsuario, espacios);
    if (!origenFinal) origenFinal = deducidos.origen;
    if (!destinoFinal) destinoFinal = deducidos.destino;
  }

  // Si aun falta origen o destino por deducir
  if (!origenFinal || !destinoFinal) {
    if (!origenFinal && !destinoFinal) {
      throw new Error('No se pudo identificar el origen ni el destino en tu peticion. Por favor seleccionalos en los desplegables.');
    } else if (!origenFinal) {
      throw new Error('No se pudo determinar el punto de origen. Por favor seleccionalo en el desplegable.');
    } else {
      throw new Error('No se pudo determinar el punto de destino. Por favor seleccionalo en el desplegable.');
    }
  }

  if (bloqueados.has(origenFinal)) {
    const esp = mapaEspacios.get(origenFinal);
    throw new Error(`El origen "${esp?.nombre || origenFinal}" tiene una incidencia activa reportada.`);
  }

  if (bloqueados.has(destinoFinal)) {
    const esp = mapaEspacios.get(destinoFinal);
    throw new Error(`El destino "${esp?.nombre || destinoFinal}" tiene una incidencia activa reportada.`);
  }

  const resultadoGrafo = calcularRutaGrafo({
    idOrigen: origenFinal,
    idDestino: destinoFinal,
    soloAccesible,
    espacios,
    conexiones,
    bloqueados
  });

  if (!resultadoGrafo) {
    throw new Error(
      soloAccesible
        ? 'No existe un camino accesible sin barreras ni escaleras hacia el destino seleccionado.'
        : 'No existe una conexion transitable entre el origen y el destino indicados.'
    );
  }

  return {
    ...resultadoGrafo,
    fuente: tieneClaveValida ? 'ia-verificada' : 'asistente-local'
  };
}
