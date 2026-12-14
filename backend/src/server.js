import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import rutasEspacios from './rutas/espacios.js';
import rutasIncidencias from './rutas/incidencias.js';
import rutasAuth from './rutas/auth.js';
import rutasNavegacion from './rutas/rutas.js';

dotenv.config();

if (!process.env.JWT_SECRET) {
  console.error('Falta JWT_SECRET en el archivo .env (mira .env.example)');
  process.exit(1);
}

const app = express();
const puerto = process.env.PUERTO || process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api/espacios', rutasEspacios);
app.use('/api/incidencias', rutasIncidencias);
app.use('/api/auth', rutasAuth);
app.use('/api/rutas', rutasNavegacion);

app.get('/api/health', (req, res) => {
  res.json({ estado: 'ok', fecha: new Date() });
});

app.listen(puerto, () => {
  console.log(`Servidor iniciado en http://localhost:${puerto}`);
});
