require('dotenv').config({ quiet: true });
const { validarEntorno } = require('./config/entorno');

validarEntorno(); // detiene el arranque si la configuración es insegura en producción

const http = require('http');
const { app, corsOrigin } = require('./app');
const { iniciarSocket } = require('./socket');
const { getPool } = require('./config/db');

const PORT = Number(process.env.PORT || 4000);
// En producción IIS recibe las peticiones y las pasa a la API, así que basta escuchar en localhost.
const HOST = process.env.HOST || '0.0.0.0';
const server = http.createServer(app);
const io = iniciarSocket(server, corsOrigin());

getPool()
  .then(() => console.log('✔ Conectado a SQL Server'))
  .catch((err) => console.error('✖ No se pudo conectar a SQL Server:', err.message));

server.listen(PORT, HOST, () => console.log(`API SGI escuchando en http://${HOST}:${PORT}`));

// Apagado ordenado: al detener el servicio de Windows se cierran conexiones y la base de datos
let cerrando = false;
async function apagar(senal) {
  if (cerrando) return;
  cerrando = true;
  console.log(`${senal} recibido, cerrando…`);
  setTimeout(() => process.exit(1), 10000).unref();
  io.close();
  server.close();
  try {
    await (await getPool()).close();
  } catch {
    // la base ya estaba desconectada
  }
  process.exit(0);
}
['SIGINT', 'SIGTERM', 'SIGBREAK'].forEach((s) => process.on(s, () => apagar(s)));
