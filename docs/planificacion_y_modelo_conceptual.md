# AccessiRoute — Memoria y Modelo Conceptual
## Planificación, Arquitectura y Alcance del Sistema

---

## 1. Contexto y Objetivo

En los centros educativos con varios edificios, plantas y desniveles, la orientación de nuevos alumnos, familias y visitantes resulta compleja, especialmente para personas con movilidad reducida.

**AccessiRoute** es una aplicación web progresiva (**PWA**) diseñada para ejecutarse en terminales y paneles táctiles situados en los accesos y pasillos del centro. Combina:

* **Plano interior 2D por plantas:** Navegación táctil adaptada al plano real del centro educativo (`1440 × 675` px) sin depender de señal GPS exterior.
* **Accesibilidad universal:** Cálculo de itinerarios adaptados que evitan escaleras y priorizan ascensores y rampas.
* **Doble motor de rutas (Normal BFS + IA):** Permite elegir entre cálculo determinista directo entre dos espacios (BFS) o consultas en lenguaje natural asistidas por Google Gemini con validación sobre el grafo.
* **Gestión colaborativa de incidencias:** Reporte rápido sobre el plano con propagación automática entre plantas para ascensores y escaleras.
* **Panel de administración protegido:** Gestión completa (CRUD) de incidencias mediante autenticación JWT.

---

## 2. Alcance Implementado y Fases

### 2.1. Módulos del Sistema

| Módulo | Funcionalidades implementadas | Estado |
|---|---|---|
| **Base de datos** | 5 tablas en PostgreSQL (`espacios`, `conexiones`, `tipos_incidencia`, `incidencias`, `usuarios`), 60 espacios, 122 conexiones y 6 tipos de incidencia | Completado |
| **API REST** | Endpoints de espacios, incidencias (con transacciones y propagación vertical), rutas (`/normal`, `/ia`, `/consultar`) y autenticación (`/login`, `/yo`) | Completado |
| **Plano interactivo** | Leaflet (`L.CRS.Simple`), cambio entre Planta 1 y Planta 2, marcadores diferenciados por tipo, popups y trazado de `Polyline` | Completado |
| **Sistema de rutas** | Modal dual con pestaña **Ruta normal** (BFS) y **Ruta con IA** (Gemini + validación topológica + respaldo local) | Completado |
| **Incidencias** | Reporte desde botón superior o desde ficha de espacio, bloqueo de duplicados y cálculo de nodo más cercano | Completado |
| **Panel Admin** | Login en `/login`, rutas protegidas con `RutaProtegida`, listado filtrable, creación, edición, resolución y borrado | Completado |

### 2.2. Decisiones de Alcance
* No se utiliza GPS exterior; toda la cartografía se apoya en coordenadas cartesianas relativas sobre el plano arquitectónico.
* El quiosco público (`/`) no exige inicio de sesión para consultar rutas o reportar incidencias; únicamente `/admin` requiere autenticación JWT con rol `admin`.
* Las rutas generadas por IA siempre se validan contra el grafo real de PostgreSQL antes de enviarse al mapa para evitar caminos inexistentes.

### 2.3. Evolución por Fases
```mermaid
flowchart TD
    F1["Fase 1: Planificación y entorno base"] --> F2["Fase 2: Base de datos PostgreSQL (5 tablas y semillas)"]
    F2 --> F3["Fase 3: Backend API REST (Express)"]
    F3 --> F4["Fase 4: Frontend base y configuración PWA"]
    F4 --> F5["Fase 5: Plano interactivo táctil (Leaflet)"]
    F5 --> F6["Fase 6: Gestión colaborativa de incidencias"]
    F6 --> F7["Fase 7: Panel de administración con JWT"]
    F7 --> F8["Fase 8: Sistema dual de rutas (BFS normal + Gemini IA)"]
```

---

## 3. Modelo Conceptual

### 3.1. Navegación sobre Grafo Topológico
La infraestructura del centro se modela como un grafo dirigido en PostgreSQL:
* **Nodos (`espacios`):** Aulas, entradas, pasillos, ascensores, escaleras, baños, dirección, gimnasio y patio exterior. Cada nodo incluye `bloque`, `planta` (`1` o `2`), `es_accesible` y coordenadas `(coord_x, coord_y)` sobre el plano `1440 × 675`.
* **Aristas (`conexiones`):** Uniones entre espacios con `tipo_conexion` (`pasillo`, `puerta`, `escalera`, `ascensor`, `rampa`) y `es_accesible` (`false` en escaleras, `true` en ascensores, rampas y pasillos).

### 3.2. Flujo de Cálculo de Rutas
```mermaid
sequenceDiagram
    autonumber
    actor Usuario
    participant Panel as Frontend (ModalRuta / MapaCentro)
    participant API as Backend (/api/rutas)
    participant BD as PostgreSQL
    participant IA as Gemini API

    Usuario->>Panel: Elige "Ruta normal" o "Ruta con IA" y marca accesibilidad
    alt Ruta normal (BFS)
        Panel->>API: POST /api/rutas/normal (idOrigen, idDestino, soloAccesible)
        API->>BD: Lee espacios, conexiones e incidencias activas
        API-->>Panel: Camino más corto validado (fuente: bfs)
    else Ruta con IA
        Panel->>API: POST /api/rutas/ia (peticionUsuario, soloAccesible)
        API->>BD: Lee grafo completo e incidencias activas
        API->>IA: Prompt contextual + JSON Schema
        IA-->>API: Propuesta JSON (origen, destino, ruta, motivo)
        API->>API: Valida topología contra el grafo (fallback BFS si falla)
        API-->>Panel: Ruta validada + explicación
    end
    Panel->>Usuario: Cambia a la planta de origen y traza Polyline sobre el mapa
```

### 3.3. Flujo de Incidencias y Administración
1. En el quiosco (`/`), cualquier usuario pulsa **Reportar**, selecciona el tipo de incidencia (cargado desde `tipos_incidencia`) y toca el plano o selecciona un espacio directamente.
2. El backend calcula si el espacio es vertical (`ascensor` o `escalera`) y, dentro de una transacción SQL, registra la incidencia en todas las plantas de ese bloque para que las rutas eviten el tramo completo.
3. En `/admin`, el administrador autenticado mediante JWT puede editar, resolver o eliminar incidencias; los cambios sobre ascensores o escaleras se aplican de forma sincronizada a las incidencias gemelas del mismo grupo.

---

## 4. Estructura del Proyecto

```text
Projecto/
├── backend/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── server.js
│       ├── db/
│       │   ├── conexion.js
│       │   ├── esquema.sql
│       │   ├── semillas.sql
│       │   ├── inicializar.js
│       │   └── crearAdmin.js
│       ├── middleware/
│       │   └── autenticacion.js
│       ├── rutas/
│       │   ├── auth.js
│       │   ├── espacios.js
│       │   ├── incidencias.js
│       │   └── rutas.js
│       └── servicios/
│           └── iaRutas.js
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── public/
│   │   ├── favicon.svg
│   │   ├── icons.svg
│   │   └── manifest.json
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── config.js
│       ├── index.css
│       ├── assets/plano-instituto.png
│       ├── contexto/AuthContext.jsx
│       ├── servicios/api.js
│       ├── paginas/
│       │   ├── PaginaMapa.jsx
│       │   ├── PaginaLogin.jsx
│       │   └── PaginaAdmin.jsx
│       └── componentes/
│           ├── MapaCentro.jsx
│           ├── ModalRuta.jsx
│           ├── ModalReportar.jsx
│           ├── FormularioIncidencia.jsx
│           ├── MarcaApp.jsx
│           └── RutaProtegida.jsx
├── docs/
└── README.md
```
