# AccessiRoute
## Sistema de Navegación Interior Accesible, Rutas con IA y Gestión de Incidencias

---

## 1. Descripción General

**AccessiRoute** es una aplicación web progresiva (**PWA**) pensada para terminales y quioscos táctiles situados en los accesos y pasillos de un centro educativo. Permite orientarse dentro de los edificios sin depender de GPS exterior y facilita el cálculo de recorridos adaptados a personas con movilidad reducida.

Funcionalidades principales implementadas:

1. **Cartografía interior 2D por plantas**: Plano arquitectónico interactivo (`1440 × 675` px) con selector entre Planta 1 (Baja) y Planta 2 (Alta), marcadores por tipo de espacio y fichas informativas al seleccionar cada aula o zona.
2. **Doble sistema de cálculo de rutas**:
   - **Ruta normal (BFS)**: Búsqueda determinista del camino más corto sobre el grafo de conexiones de PostgreSQL, evitando escaleras o espacios no adaptados si se activa el modo de movilidad reducida y esquivando incidencias activas.
   - **Ruta con IA (Google Gemini)**: Interpretación de peticiones en lenguaje natural mediante `@google/genai` con salida JSON estructurada (`Structured Outputs`), validación topológica contra el grafo real de PostgreSQL y respaldo automático en lenguaje natural local si la API externa no está disponible.
3. **Gestión colaborativa de incidencias**: Reporte táctil desde el mapa o desde un espacio concreto con catálogo dinámico de tipos (`tipos_incidencia`), detección del nodo más cercano por distancia euclídea y propagación automática entre plantas cuando la avería afecta a un ascensor o escalera.
4. **Panel de administración con JWT**: Acceso protegido en `/login` y `/admin` para listar, filtrar, editar, resolver y eliminar incidencias desde una interfaz de gestión.

---

## 2. Arquitectura del Sistema

```mermaid
flowchart TD
    subgraph Cliente ["Frontend (React + Vite + React Router)"]
        MapaPage["PaginaMapa (/)"]
        Mapa["MapaCentro (Leaflet L.CRS.Simple 1440x675)"]
        ModalRutas["ModalRuta (Modo Normal / Modo IA)"]
        ModalRep["ModalReportar"]
        Login["PaginaLogin (/login)"]
        Admin["PaginaAdmin (/admin - Protegida)"]
    end

    subgraph Servidor ["Backend API (Node.js + Express)"]
        RouterEspacios["/api/espacios"]
        RouterIncidencias["/api/incidencias"]
        RouterRutas["/api/rutas (/normal, /ia, /consultar)"]
        RouterAuth["/api/auth (/login, /yo)"]
        MiddlewareJWT["Middleware JWT (verificarToken, soloAdmin)"]
        ServicioRutas["Servicio iaRutas.js (BFS + Gemini)"]
    end

    subgraph Persistencia ["Base de Datos (PostgreSQL)"]
        T_Espacios[("espacios (60)")]
        T_Conexiones[("conexiones (122)")]
        T_TiposIncidencia[("tipos_incidencia (6)")]
        T_Incidencias[("incidencias")]
        T_Usuarios[("usuarios")]
    end

    subgraph Nube ["Google Cloud"]
        GeminiModel["Gemini Flash (Structured Outputs)"]
    end

    MapaPage --> Mapa
    MapaPage --> ModalRutas
    MapaPage --> ModalRep
    Mapa -->|GET| RouterEspacios
    Mapa -->|GET| RouterIncidencias
    ModalRep -->|GET /tipos, POST| RouterIncidencias
    ModalRutas -->|POST /normal, /ia| RouterRutas
    Login -->|POST /login| RouterAuth
    Admin -->|PUT, PATCH, DELETE + Bearer JWT| MiddlewareJWT
    MiddlewareJWT --> RouterIncidencias

    RouterEspacios --> T_Espacios
    RouterIncidencias --> T_TiposIncidencia
    RouterIncidencias --> T_Incidencias
    RouterAuth --> T_Usuarios

    RouterRutas --> ServicioRutas
    ServicioRutas -->|Lectura de grafo e incidencias| Persistencia
    ServicioRutas -->|Prompt + JSON Schema| GeminiModel
    GeminiModel -->|Ruta JSON| ServicioRutas
    ServicioRutas -->|Ruta validada| Mapa
```

---

## 3. Pila Tecnológica

| Capa | Tecnología | Uso en el proyecto |
|---|---|---|
| **Base de Datos** | **PostgreSQL** (`pg`) | Almacenamiento relacional del grafo del centro (`espacios`, `conexiones`), catálogo `tipos_incidencia`, registro de `incidencias` y cuentas `usuarios`. |
| **Backend** | **Node.js + Express 5** | API REST en módulos ES (`import/export`), CORS, pool de conexiones y middlewares de autenticación. |
| **Autenticación** | **JWT + bcryptjs** | Tokens firmados (`jsonwebtoken`) con rol `admin` y contraseñas cifradas con hash `bcrypt`. |
| **Inteligencia Artificial** | **Google Gemini SDK** (`@google/genai`) | Razonamiento sobre lenguaje natural y salida estructurada (`Type.OBJECT`) con validación posterior sobre el grafo. |
| **Frontend** | **React + Vite + React Router** | Vistas separadas para el quiosco público (`/`), inicio de sesión (`/login`) y administración (`/admin`). |
| **Cartografía** | **Leaflet + React-Leaflet** | Plano 2D con `L.CRS.Simple` (`1440 × 675`), marcadores `L.divIcon`, popups y trazado de rutas con `Polyline`. |
| **PWA** | **Web App Manifest** | Configuración en `frontend/public/manifest.json` (`display: standalone`, icono SVG) para uso en pantalla táctil. |

---

## 4. Modelo de Datos (PostgreSQL)

Definido en [`backend/src/db/esquema.sql`](file:///home/ajandaoui/DAW/Projecto/backend/src/db/esquema.sql) y poblado con [`backend/src/db/semillas.sql`](file:///home/ajandaoui/DAW/Projecto/backend/src/db/semillas.sql).

```mermaid
erDiagram
    espacios ||--o{ conexiones : "origen / destino"
    espacios ||--o{ incidencias : "contiene"
    tipos_incidencia ||--o{ incidencias : "clasifica"

    espacios {
        varchar id PK "Ej: A-P1-ENTRADA, A-P1-AULA-01"
        varchar nombre "Nombre visible del espacio"
        char bloque "Bloque: A, B, C, D"
        int planta "1 (Baja), 2 (Alta)"
        varchar tipo "aula, pasillo, ascensor, escalera, bano, direccion, gimnasio, entrada"
        boolean es_accesible "True si no tiene barreras"
        double coord_x "Coordenada X en plano 1440x675"
        double coord_y "Coordenada Y en plano 1440x675"
    }

    conexiones {
        serial id PK
        varchar id_espacio_origen FK "espacios(id) ON DELETE CASCADE"
        varchar id_espacio_destino FK "espacios(id) ON DELETE CASCADE"
        varchar tipo_conexion "pasillo, puerta, escalera, ascensor, rampa"
        boolean es_accesible "False en tramos con escaleras"
    }

    tipos_incidencia {
        varchar id PK "obstaculo, ascensor, puerta, rampa, paso_bloqueado, otro"
        varchar nombre "Nombre legible en el selector"
        text descripcion "Detalle del tipo de problema"
        varchar color "Color hexadecimal (#f59e0b)"
    }

    incidencias {
        serial id PK
        varchar id_espacio FK "espacios(id) ON DELETE CASCADE"
        varchar tipo FK "tipos_incidencia(id) ON UPDATE CASCADE"
        text descripcion "Descripcion opcional"
        varchar estado "activa o resuelta"
        timestamp fecha_incidencia "Fecha y hora del reporte"
    }

    usuarios {
        serial id PK
        varchar nombre_usuario UK "Usuario unico de administracion"
        varchar password_hash "Hash bcrypt de la contraseña"
        varchar rol "Rol del usuario (admin)"
        timestamp creado_en "Fecha de creacion"
    }
```

### Datos iniciales (`semillas.sql`)
- **60 espacios** distribuidos en los bloques A, B, C, D y el patio exterior (`EXT-PATIO`), en Plantas 1 y 2.
- **122 conexiones** bidireccionales que modelan pasillos, puertas, escaleras (`es_accesible = false`) y ascensores (`es_accesible = true`).
- **6 tipos de incidencia**: `obstaculo` (`#ea580c`), `ascensor` (`#8b5cf6`), `puerta` (`#10b981`), `rampa` (`#0284c7`), `paso_bloqueado` (`#ef4444`) y `otro` (`#f59e0b`).

---

## 5. Funcionamiento de los Módulos

### 5.1. Plano Interactivo e Iconografía (`MapaCentro.jsx`)
El plano utiliza `L.CRS.Simple` con dimensiones reales `1440 × 675` y se adapta automáticamente al contenedor manteniendo la escala completa (`AjustarPlanoPantalla`).

**Iconos y estilos visuales de los marcadores:**

| Elemento | Icono | Color de fondo | Condición |
|---|---|---|---|
| **Entrada** | 🚪 | `#10b981` | `tipo === 'entrada'` |
| **Aula** | 📚 | `#2563eb` | `tipo === 'aula'` |
| **Ascensor** | 🛗 | `#8b5cf6` | `tipo === 'ascensor'` |
| **Escalera** | 🪜 | `#64748b` | `tipo === 'escalera'` |
| **Dirección / Secretaría** | 🏛️ | `#2563eb` | `tipo === 'direccion'` |
| **Gimnasio** | 🏀 | `#2563eb` | `tipo === 'gimnasio'` |
| **Pasillo** | 🚶 | `#2563eb` | `tipo === 'pasillo'` |
| **Sala de Actos** | 🎭 | `#ec4899` | `id` incluye `ACTOS` |
| **Patio Central** | 🌳 | `#15803d` | `id` incluye `PATIO` |
| **Baño Hombres / Mujeres** | 🚹 / 🚺 | `#0284c7` / `#db2777` | `id` incluye `BANO-H` / `BANO-M` |
| **Espacio con incidencia** | 🚨 | `#ef4444` | Tiene incidencia `activa` |
| **Marcador de incidencia** | ⚠️ | `color_tipo` de la BD | Capa de incidencias activas |
| **Origen / Destino de ruta** | 📍 / 🏁 | `#16a34a` / `#f59e0b` | Primer / último nodo de `rutaActiva` |
| **Chincheta de reporte** | 📍 | `#ef4444` | Punto tocado en modo reporte |

Los nodos que forman parte de una ruta activa muestran un borde luminoso (`#38bdf8`, `#22c55e` en origen y `#fbbf24` en destino) conectados mediante una `Polyline` azul discontinua (`#38bdf8`). Al calcular una ruta nueva, el mapa cambia automáticamente a la planta del punto de origen una sola vez (controlado mediante `useRef`) para permitir al usuario cambiar de planta libremente después.

### 5.2. Doble Sistema de Rutas (`ModalRuta.jsx` + `rutas.js` + `iaRutas.js`)
Desde el botón **Rutas** se abre un modal con dos pestañas:

1. **Ruta normal (`POST /api/rutas/normal`)**:
   - El usuario selecciona **Origen** y **Destino** en los desplegables y opcionalmente marca **Ruta accesible (Movilidad reducida)**.
   - El backend ejecuta `calcularRutaNormal` (algoritmo BFS sobre el grafo de PostgreSQL), garantizando el camino con menor número de tramos, bloqueando nodos con incidencias activas y descartando conexiones o espacios con `es_accesible = false` cuando se solicita accesibilidad.

2. **Ruta con IA (`POST /api/rutas/ia`)**:
   - El usuario escribe una petición en lenguaje natural (por ejemplo, *"Estoy en la entrada principal y quiero ir al aula A-04 sin escaleras"*) y opcionalmente apoya con los selectores (*"Dedúzcalo la IA"*).
   - `calcularRutaConIA` consulta `espacios`, `conexiones` e `incidencias` activas y llama a Google Gemini (`gemini-3.8-flash` con respaldo `gemini-3.5-flash-lite` y `gemini-3.1-flash-lite`) exigiendo una respuesta JSON estricta (`origen`, `destino`, `ruta`, `barreras_evitadas`, `motivo`).
   - **Validación topológica (`validarRutaGrafo`)**: Antes de devolver la ruta al cliente, el servidor comprueba que cada salto existe en `conexiones`, no pasa por incidencias y respeta `soloAccesible`. Si hay cualquier discrepancia o si la API de Gemini no está configurada o falla, el sistema deduce los espacios del texto (`deducirEspaciosPorTexto`) y calcula la ruta exacta mediante BFS.

### 5.3. Reporte de Incidencias y Propagación Vertical (`incidencias.js`)
- Desde el quiosco público, el usuario puede pulsar **Reportar** (elegir tipo y tocar el plano, asociando automáticamente el espacio más cercano por distancia euclídea) o pulsar **Reportar incidencia aquí** dentro del popup de un espacio.
- Si el espacio afectado es de tipo `ascensor` o `escalera`, la incidencia se replica automáticamente en todas las plantas del mismo bloque dentro de una transacción SQL.
- Se impide registrar incidencias duplicadas activas sobre el mismo espacio o grupo vertical (`409 Conflict`).

### 5.4. Panel de Administración (`/login` y `/admin`)
- Autenticación mediante `POST /api/auth/login` con usuario y contraseña validados contra `usuarios` (`bcrypt`), devolviendo un token JWT (`JWT_SECRET`).
- El frontend almacena la sesión en `AuthContext` y protege `/admin` con `RutaProtegida`.
- En `PaginaAdmin`, el administrador puede ver todas las incidencias (`activa`, `resuelta` o `todas`), crear nuevas incidencias, editar tipo/descripción/estado, resolverlas en un clic o eliminarlas (sincronizando también las incidencias gemelas de ascensores y escaleras).

---

## 6. Endpoints de la API REST

| Método | Endpoint | Acceso | Descripción | Parámetros / Cuerpo |
|---|---|---|---|---|
| `GET` | `/api/health` | Público | Estado del servidor | — |
| `GET` | `/api/espacios` | Público | Lista de espacios con flag `tiene_incidencia` | — |
| `GET` | `/api/espacios/:id` | Público | Detalle de un espacio concreto | `id` en URL |
| `GET` | `/api/incidencias/tipos` | Público | Catálogo de tipos de incidencia | — |
| `GET` | `/api/incidencias` | Público | Listado de incidencias | `?estado=activa\|resuelta\|todas` |
| `POST` | `/api/incidencias` | Público | Registrar incidencia (con propagación vertical) | `{ id_espacio, tipo, descripcion }` |
| `PUT` | `/api/incidencias/:id` | Admin (JWT) | Editar tipo, descripción o estado | `{ tipo, descripcion, estado }` |
| `PATCH` | `/api/incidencias/:id/resolver` | Admin (JWT) | Marcar incidencia (y gemelas) como resuelta | `id` en URL |
| `DELETE` | `/api/incidencias/:id` | Admin (JWT) | Eliminar incidencia (y gemelas) | `id` en URL |
| `POST` | `/api/rutas/normal` | Público | Cálculo de ruta determinista (BFS) | `{ idOrigen, idDestino, soloAccesible }` |
| `POST` | `/api/rutas/ia` | Público | Cálculo de ruta en lenguaje natural con IA | `{ peticionUsuario, idOrigen, idDestino, soloAccesible }` |
| `POST` | `/api/rutas/consultar` | Público | Endpoint unificado para ambos modos | `{ modo, peticionUsuario, idOrigen, idDestino, soloAccesible }` |
| `POST` | `/api/auth/login` | Público | Inicio de sesión y emisión de JWT | `{ nombre_usuario, password }` |
| `GET` | `/api/auth/yo` | JWT | Verificar sesión y devolver datos del usuario | Cabecera `Authorization: Bearer <token>` |

---

## 7. Estructura del Repositorio

```text
Projecto/
├── backend/
│   ├── .env                         # Variables de entorno locales (no subir a Git)
│   ├── .env.example                 # Plantilla de variables necesarias
│   ├── package.json                 # Dependencias: express, pg, bcryptjs, jsonwebtoken, @google/genai, cors, dotenv
│   └── src/
│       ├── server.js                # Servidor Express, CORS y montaje de rutas
│       ├── db/
│       │   ├── conexion.js          # Pool de conexiones PostgreSQL
│       │   ├── esquema.sql          # Creación de las 5 tablas relacionales
│       │   ├── semillas.sql         # 60 espacios, 122 conexiones y 6 tipos de incidencia
│       │   ├── inicializar.js       # Script "npm run db:init"
│       │   └── crearAdmin.js        # Script "npm run db:admin" para crear/actualizar admin
│       ├── middleware/
│       │   └── autenticacion.js     # Middlewares verificarToken y soloAdmin
│       ├── rutas/
│       │   ├── auth.js              # Login y verificación de sesión (/api/auth)
│       │   ├── espacios.js          # Consulta de espacios (/api/espacios)
│       │   ├── incidencias.js       # CRUD de incidencias (/api/incidencias)
│       │   └── rutas.js             # Rutas normales e IA (/api/rutas)
│       └── servicios/
│           └── iaRutas.js           # Motor BFS, integración Gemini IA y validación de grafo
├── frontend/
│   ├── package.json                 # React, React Router, Leaflet, React-Leaflet, Vite
│   ├── vite.config.js               # Configuración de Vite
│   ├── public/
│   │   ├── favicon.svg              # Icono principal / PWA
│   │   ├── icons.svg                # Recursos gráficos
│   │   └── manifest.json            # Manifiesto PWA para quiosco táctil
│   └── src/
│       ├── main.jsx                 # Arranque con BrowserRouter y AuthProvider
│       ├── App.jsx                  # Definición de rutas (/, /login, /admin)
│       ├── config.js                # URL base de la API (VITE_API_URL)
│       ├── index.css                # Estilos generales, tarjetas, modales y panel admin
│       ├── assets/
│       │   └── plano-instituto.png  # Imagen del plano arquitectónico (1440x675)
│       ├── contexto/
│       │   └── AuthContext.jsx      # Estado global de sesión JWT
│       ├── servicios/
│       │   └── api.js               # Cliente HTTP con manejo de errores y token Bearer
│       ├── paginas/
│       │   ├── PaginaMapa.jsx       # Vista principal del quiosco táctil
│       │   ├── PaginaLogin.jsx      # Formulario de acceso al panel admin
│       │   └── PaginaAdmin.jsx      # Gestión CRUD de incidencias
│       └── componentes/
│           ├── MapaCentro.jsx       # Plano Leaflet, marcadores, plantas y Polyline de rutas
│           ├── ModalRuta.jsx        # Buscador dual de rutas (Normal / IA)
│           ├── ModalReportar.jsx    # Selector táctil de tipos de incidencia
│           ├── FormularioIncidencia.jsx # Formulario de creación/edición en admin
│           ├── MarcaApp.jsx         # Logotipo y cabecera de marca
│           └── RutaProtegida.jsx    # Guardia de ruta para rol admin
├── docs/
│   ├── planificacion_y_modelo_conceptual.md
│   └── guia_tecnica_arquitectura_y_tecnologias.md
└── README.md
```

---

## 8. Instalación y Puesta en Marcha

### Requisitos Previos
- **Node.js** (v18 o superior) y **npm**.
- **PostgreSQL** (v14 o superior).
- Clave de API de **Google Gemini** (opcional si solo se usa el modo normal o el respaldo local).

### 1. Configurar PostgreSQL
```sql
CREATE USER accessiuser WITH PASSWORD 'accessipass';
CREATE DATABASE accessiroute OWNER accessiuser;
GRANT ALL PRIVILEGES ON DATABASE accessiroute TO accessiuser;
```

### 2. Configurar y arrancar el Backend
```bash
cd backend
npm install
cp .env.example .env
```

Completar `backend/.env`:
```env
PORT=3001
NODE_ENV=development

DB_HOST=localhost
DB_PORT=5432
DB_NAME=accessiroute
DB_USER=accessiuser
DB_PASSWORD=accessipass

GEMINI_API_KEY=tu_api_key_de_gemini
GEMINI_MODEL=gemini-3.8-flash

JWT_SECRET=una_clave_secreta_larga
JWT_EXPIRA=2h

ADMIN_USUARIO=admin
ADMIN_PASSWORD=tu_password_admin
```

Inicializar tablas, cargar datos del centro y crear el usuario administrador:
```bash
npm run db:init
npm run db:admin
npm run dev
```
El servidor quedará escuchando en `http://localhost:3001`.

### 3. Configurar y arrancar el Frontend
En otra terminal:
```bash
cd frontend
npm install
npm run dev
```
La aplicación estará disponible en `http://localhost:5173`.

---

## 9. Repositorio
[https://github.com/aarxn212/ProyectoAccesIRoute](https://github.com/aarxn212/ProyectoAccesIRoute)
