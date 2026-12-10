const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const routes = require('./routes');
const manejadorErrores = require('./middleware/errores');
const { CARPETA } = require('./middleware/upload');
const { verificarFirma } = require('./utils/firmas');
const { corsOrigin, trustProxy, esProduccion } = require('./config/entorno');

const app = express();
app.disable('x-powered-by');
// Detrás de IIS (proxy inverso) Express necesita saberlo para conocer la IP real del cliente
app.set('trust proxy', trustProxy());
// Encabezados de seguridad. La API solo devuelve JSON e imágenes, por eso la CSP es la más restrictiva.
app.use(
  helmet({
    contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // permite mostrar las fotos en el panel y la app
    hsts: false, // HSTS lo envía IIS (web.config), que es quien atiende HTTPS
  })
);
app.use(cors({ origin: corsOrigin() }));
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan(esProduccion() ? 'combined' : 'dev')); // bitácora de peticiones

// Imágenes subidas: solo con enlace firmado que entrega la API (ver utils/firmas.js)
app.use('/uploads', verificarFirma, express.static(CARPETA, { maxAge: '1d', index: false }));

app.get('/api/salud', (_req, res) => res.json({ ok: true, servicio: 'SGI Mexticacán' }));
app.use('/api', routes);
app.use((_req, res) => res.status(404).json({ mensaje: 'Ruta no encontrada' }));
app.use(manejadorErrores);

module.exports = { app, corsOrigin };
