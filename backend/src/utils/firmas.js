// Enlaces firmados para las fotos. Las imágenes ya no son públicas: la API solo entrega
// la ruta con una firma (HMAC) después de comprobar que el usuario puede ver la incidencia.
// La firma vence entre 24 y 48 h; el enlace no cambia durante el día para aprovechar la caché.
const crypto = require('crypto');
const path = require('path');

const DIA = 86400; // segundos

function secreto() {
  return process.env.UPLOADS_SECRET || process.env.JWT_SECRET;
}

function calcularFirma(archivo, exp) {
  return crypto.createHmac('sha256', secreto()).update(`${archivo}:${exp}`).digest('base64url');
}

// "uploads/abc.jpg" -> "uploads/abc.jpg?exp=...&firma=..."
function firmarRuta(ruta) {
  if (!ruta) return ruta;
  const archivo = path.basename(ruta.split('?')[0]); // idempotente si ya venía firmada
  const exp = (Math.floor(Date.now() / 1000 / DIA) + 2) * DIA;
  return `uploads/${archivo}?exp=${exp}&firma=${calcularFirma(archivo, exp)}`;
}

// Firma la imagen principal de una incidencia (si la tiene).
function firmarIncidencia(inc) {
  return inc && inc.ImagenPrincipal ? { ...inc, ImagenPrincipal: firmarRuta(inc.ImagenPrincipal) } : inc;
}

// Middleware para /uploads: deja pasar solo enlaces con firma válida y vigente.
function verificarFirma(req, res, next) {
  const archivo = path.basename(req.path);
  const exp = Number(req.query.exp);
  const firma = String(req.query.firma || '');
  const esperada = calcularFirma(archivo, exp);
  const valida =
    Number.isInteger(exp) &&
    exp > Date.now() / 1000 &&
    firma.length === esperada.length &&
    crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada));
  if (!valida) return res.status(403).json({ mensaje: 'Enlace de imagen inválido o vencido' });
  next();
}

module.exports = { firmarRuta, firmarIncidencia, verificarFirma };
