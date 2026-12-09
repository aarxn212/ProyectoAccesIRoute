# Guía Técnica de AccessiRoute
## Arquitectura, Módulos, Base de Datos y Decisiones Técnicas

---

## 1. Visión General

**AccessiRoute** es una aplicación web progresiva (**PWA**) orientada a pantallas táctiles de pared y quioscos interactivos en centros educativos. Su objetivo es facilitar la orientación interior y garantizar itinerarios accesibles en tiempo real mediante cuatro componentes principales:

1. **Cartografía interior 2D**: Plano arquitectónico (`1440 × 675` px) con cambio de planta (`Planta 1` y `Planta 2`) sin dependencia de GPS.
2. **Doble motor de rutas**:
   - **Ruta normal (BFS)**: Búsqueda determinista del camino más corto sobre el grafo de PostgreSQL.
   - **Ruta con IA (Gemini API)**: Interpretación de lenguaje natural mediante `@google/genai` con `Structured Outputs`, validación topológica contra el grafo y respaldo determinista local.
3. **Gestión colaborativa de incidencias**: Reporte directo desde el mapa o desde cada espacio, con propagación automática entre plantas para ascensores y escaleras.
4. **Panel de administración con JWT**: Gestión CRUD de incidencias protegida por rol `admin`.

---

## 2. Pila Tecnológica

| Capa | Tecnología | Motivo de elección |
|---|---|---|
| **Base de Datos** | **PostgreSQL** (`pg`) | Integridad referencial (`ON DELETE CASCADE`, `ON UPDATE CASCADE`), transacciones ACID para operaciones multi-planta y modelado relacional del grafo (`espacios` y `conexiones`). |
| **Backend** | **Node.js + Express 5** | Servidor ligero en ES Modules con pool de conexiones a PostgreSQL, middlewares JWT y endpoints REST separados por dominio. |
| **Autenticación** | **jsonwebtoken + bcryptjs** | Emisión de tokens firmados para `/admin` y almacenamiento seguro de contraseñas mediante hash `bcrypt`. |
| **IA** | **Google Gemini SDK** (`@google/genai`) | Salida JSON forzada mediante `responseSchema` (`Type.OBJECT`) para interpretar lenguaje natural sin romper el contrato de datos. |
| **Frontend** | **React + Vite + React Router** | Separación limpia entre el quiosco público (`/`), el acceso de administradores (`/login`) y el panel de gestión (`/admin`). |
| **Cartografía** | **Leaflet + React-Leaflet** | Sistema de coordenadas planas `L.CRS.Simple` sobre imagen PNG, marcadores `divIcon` personalizados y trazado con `Polyline`. |

---

## 3. Arquitectura por Módulos

```mermaid
flowchart TD
    subgraph Frontend ["Frontend (React + Vite)"]
        PagMapa["PaginaMapa (/)"]
        Mapa["MapaCentro (L.CRS.Simple 1440x675)"]
        ModalRutas["ModalRuta (Normal / IA)"]
        ModalRep["ModalReportar"]
        PagLogin["PaginaLogin (/login)"]
        PagAdmin["PaginaAdmin (/admin)"]
    end

    subgraph Backend ["Backend (Node.js + Express)"]
        R_Esp["/api/espacios"]
        R_Inc["/api/incidencias"]
        R_Rut["/api/rutas (/normal, /ia, /consultar)"]
        R_Auth["/api/auth (/login, /yo)"]
        MW["Middleware JWT (verificarToken, soloAdmin)"]
        S_Rutas["iaRutas.js (BFS + Gemini + Validación)"]
    end

    subgraph DB ["PostgreSQL (accessiroute)"]
        T1[("espacios")]
        T2[("conexiones")]
        T3[("tipos_incidencia")]
        T4[("incidencias")]
        T5[("usuarios")]
    end

    PagMapa --> Mapa
    PagMapa --> ModalRutas
    PagMapa --> ModalRep
    Mapa --> R_Esp
    Mapa --> R_Inc
    ModalRep --> R_Inc
    ModalRutas --> R_Rut
    PagLogin --> R_Auth
    PagAdmin -->|Bearer JWT| MW --> R_Inc
    R_Rut --> S_Rutas
    S_Rutas --> T1
    S_Rutas --> T2
    S_Rutas --> T4
    R_Esp --> T1
    R_Inc --> T3
    R_Inc --> T4
    R_Auth --> T5
```

---

## 4. Detalle de Módulos

### Módulo 1: Base de Datos (`backend/src/db/`)
Definida en [`esquema.sql`](file:///home/ajandaoui/DAW/Projecto/backend/src/db/esquema.sql) y cargada mediante [`inicializar.js`](file:///home/ajandaoui/DAW/Projecto/backend/src/db/inicializar.js) (`npm run db:init`) y [`crearAdmin.js`](file:///home/ajandaoui/DAW/Projecto/backend/src/db/crearAdmin.js) (`npm run db:admin`):

1. **`espacios`** (60 filas en `semillas.sql`):
   - `id VARCHAR(50) PRIMARY KEY` (ej. `A-P1-ENTRADA`, `A-P1-AULA-01`, `EXT-PATIO`).
   - `nombre VARCHAR(100) NOT NULL`, `bloque CHAR(1) NOT NULL`, `planta INT NOT NULL` (`1` Baja, `2` Alta).
   - `tipo VARCHAR(30) NOT NULL` (`aula`, `pasillo`, `escalera`, `ascensor`, `bano`, `direccion`, `gimnasio`, `entrada`).
   - `es_accesible BOOLEAN DEFAULT true`, `coord_x DOUBLE PRECISION`, `coord_y DOUBLE PRECISION`.
2. **`conexiones`** (122 filas bidireccionales en `semillas.sql`):
   - `id SERIAL PRIMARY KEY`, `id_espacio_origen`, `id_espacio_destino` (`REFERENCES espacios(id) ON DELETE CASCADE`).
   - `tipo_conexion VARCHAR(30) NOT NULL` (`pasillo`, `puerta`, `escalera`, `ascensor`, `rampa`).
   - `es_accesible BOOLEAN DEFAULT true` y restricción `UNIQUE (id_espacio_origen, id_espacio_destino)` (`conexion_unica`).
3. **`tipos_incidencia`** (6 filas):
   - `id VARCHAR(30) PRIMARY KEY` (`obstaculo`, `ascensor`, `puerta`, `rampa`, `paso_bloqueado`, `otro`).
   - `nombre`, `descripcion`, `color` (hexadecimal).
4. **`incidencias`**:
   - `id SERIAL PRIMARY KEY`, `id_espacio` (`ON DELETE CASCADE`), `tipo` (`CONSTRAINT fk_incidencias_tipo` con `ON UPDATE CASCADE`).
   - `descripcion TEXT`, `estado VARCHAR(20) DEFAULT 'activa'` (`activa` / `resuelta`), `fecha_incidencia TIMESTAMP WITHOUT TIME ZONE`.
5. **`usuarios`**:
   - `id SERIAL PRIMARY KEY`, `nombre_usuario VARCHAR(50) UNIQUE NOT NULL`, `password_hash VARCHAR(255) NOT NULL`, `rol VARCHAR(20) DEFAULT 'admin'`, `creado_en`.

---

### Módulo 2: Motor de Rutas Normal e IA (`backend/src/rutas/rutas.js` y `backend/src/servicios/iaRutas.js`)

1. **Modo Normal (`POST /api/rutas/normal`)**:
   - Ejecuta `calcularRutaNormal`, que obtiene `espacios`, `conexiones` e `incidencias` activas mediante `obtenerDatosGrafo()` y aplica búsqueda en anchura (`calcularRutaGrafo` — BFS).
   - Garantiza el camino con menor número de saltos, rechaza origen/destino con incidencia activa y evita conexiones o nodos no accesibles cuando `soloAccesible = true`.
2. **Modo IA (`POST /api/rutas/ia`)**:
   - Ejecuta `calcularRutaConIA`: inyecta el grafo actualizado y las incidencias activas en el prompt de Gemini (`gemini-3.8-flash`, con respaldo `gemini-3.5-flash-lite` y `gemini-3.1-flash-lite`) usando `responseSchema` (`esquemaRespuestaRuta`).
   - Valida la respuesta mediante `validarRutaGrafo` comprobando que cada paso consecutivo exista en `conexiones`, no atraviese incidencias y cumpla `soloAccesible`.
   - Si la IA propone un salto inválido o no hay conectividad/clave válida, `deducirEspaciosPorTexto` extrae origen y destino por puntuación de tokens y `calcularRutaGrafo` resuelve el trayecto exacto por BFS.

---

### Módulo 3: Incidencias y Autenticación (`incidencias.js`, `auth.js`, `autenticacion.js`)

- **Propagación vertical**: Al crear, editar, resolver o borrar una incidencia sobre un espacio `ascensor` o `escalera`, las operaciones se ejecutan dentro de una transacción SQL (`enTransaccion`) afectando a todas las plantas del mismo bloque.
- **Prevención de duplicados**: Se comprueba antes de insertar o reabrir que no exista otra incidencia `activa` en el espacio ni en su par vertical (`409 Conflict`).
- **Seguridad JWT**: `verificarToken` valida `Authorization: Bearer <token>` y `soloAdmin` restringe las rutas `PUT /api/incidencias/:id`, `PATCH /api/incidencias/:id/resolver` y `DELETE /api/incidencias/:id`.

---

### Módulo 4: Interfaz Cartográfica y Panel Admin (`frontend/src/`)

- **`MapaCentro.jsx`**:
  - Renderiza `plano-instituto.png` (`1440 × 675`) en `L.CRS.Simple` ajustando el zoom automáticamente al contenedor.
  - Diferencia marcadores por tipo (`🚪` entrada, `📚` aula, `🛗` ascensor, `🪜` escalera, `🏛️` dirección, `🏀` gimnasio, `🚶` pasillo, `🎭` actos, `🌳` patio, `🚹`/`🚺` baños, `🚨` espacio con incidencia, `⚠️` incidencia activa, `📍` origen / chincheta, `🏁` destino).
  - Traza la ruta activa con `Polyline` azul discontinua (`#38bdf8`) y cambia a la planta de origen una única vez por ruta calculada mediante `useRef`.
- **`ModalRuta.jsx`**:
  - Selector de pestañas entre **Ruta normal** y **Ruta con IA**, con soporte de accesibilidad (`soloAccesible`).
- **`PaginaMapa.jsx`, `PaginaLogin.jsx`, `PaginaAdmin.jsx`**:
  - `PaginaMapa` coordina el mapa, el panel flotante de ruta activa, la ficha del espacio seleccionado y los modales de rutas y reporte.
  - `PaginaLogin` y `PaginaAdmin` (envuelta en `RutaProtegida` y `AuthContext`) permiten gestionar el ciclo completo de incidencias desde la interfaz web.
