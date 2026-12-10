// Límite de intentos para evitar ataques de fuerza bruta contra contraseñas
// y registros masivos de cuentas. Los valores se ajustan en .env.
const { rateLimit } = require('express-rate-limit');

const mensaje = (texto) => ({ mensaje: texto });

// Solo cuentan los inicios de sesión fallidos.
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LIMITE_LOGIN_15MIN || 10),
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: mensaje('Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.'),
});

const limiteRegistro = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.LIMITE_REGISTRO_HORA || 10),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: mensaje('Se crearon demasiadas cuentas desde esta red. Inténtalo más tarde.'),
});

module.exports = { limiteLogin, limiteRegistro };
