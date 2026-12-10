// Revisa la configuración al arrancar. En producción (NODE_ENV=production) el servidor
// NO arranca si encuentra una configuración insegura.
const esProduccion = () => process.env.NODE_ENV === 'production';

function validarEntorno() {
  const errores = [];
  const avisos = [];
  const secreto = process.env.JWT_SECRET || '';

  if (!secreto) errores.push('Falta JWT_SECRET.');

  if (esProduccion()) {
    if (secreto.length < 32 || /cambia-esta|dev-secret/i.test(secreto)) {
      errores.push('JWT_SECRET debe ser una cadena aleatoria de al menos 32 caracteres (no uses el valor de ejemplo).');
    }
    if ((process.env.CORS_ORIGIN || '').trim() === '*') {
      errores.push('CORS_ORIGIN no puede ser "*" en producción. Déjalo vacío si el panel y la API están en el mismo dominio, o pon el dominio exacto del panel.');
    }
    if ((process.env.DB_USER || '').toLowerCase() === 'sa') {
      errores.push('No uses el usuario "sa" de SQL Server en producción. Crea el usuario de la aplicación con database/04_usuario_aplicacion.sql.');
    }
    if (!process.env.DB_PASSWORD) errores.push('Falta DB_PASSWORD.');
    if (!process.env.TRUST_PROXY) {
      avisos.push('TRUST_PROXY no está definido: detrás de IIS usa TRUST_PROXY=loopback para que el límite de intentos vea la IP real.');
    }
  }

  avisos.forEach((a) => console.warn(`⚠ ${a}`));
  if (errores.length) {
    console.error('✖ Configuración inválida en backend/.env:');
    errores.forEach((e) => console.error(`   - ${e}`));
    process.exit(1);
  }
}

// Valor de "trust proxy" de Express a partir de TRUST_PROXY (loopback, un número de saltos, o una IP).
function trustProxy() {
  const v = (process.env.TRUST_PROXY || '').trim();
  if (!v || v === 'false') return false;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

// CORS: "*" (solo desarrollo), vacío (sin CORS: mismo dominio) o lista separada por comas.
function corsOrigin() {
  const v = process.env.CORS_ORIGIN;
  if (v === undefined) return esProduccion() ? false : '*';
  if (v.trim() === '') return false;
  if (v.trim() === '*') return '*';
  return v.split(',').map((s) => s.trim());
}

module.exports = { validarEntorno, trustProxy, corsOrigin, esProduccion };
