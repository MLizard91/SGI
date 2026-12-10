// Middleware de autenticación (JWT) y autorización por rol.
const jwt = require('jsonwebtoken');
const { sql, request } = require('../config/db');
const { HttpError } = require('../utils/errores');

/* Verifica el token y consulta el usuario en la base de datos en cada petición.
   Así, si un administrador desactiva una cuenta o le cambia el rol o el área,
   el cambio aplica de inmediato y no hasta que venza el token. */
async function usuarioDesdeToken(token) {
  if (!token) throw new HttpError(401, 'Debes iniciar sesión');
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Sesión inválida o expirada');
  }
  const r = await (await request()).input('Id', sql.Int, payload.id).query(`
    SELECT u.IdUsuario, u.Nombre, u.IdArea, u.Activo, r.Nombre AS Rol
      FROM Usuarios u JOIN Roles r ON r.IdRol = u.IdRol
     WHERE u.IdUsuario = @Id`);
  const u = r.recordset[0];
  if (!u) throw new HttpError(401, 'Sesión inválida o expirada');
  if (!u.Activo) throw new HttpError(401, 'Tu cuenta está desactivada');
  return { id: u.IdUsuario, nombre: u.Nombre, rol: u.Rol, idArea: u.IdArea };
}

async function verificarToken(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  req.usuario = await usuarioDesdeToken(token); // Express 5 pasa los errores al manejador
  next();
}

// Uso: router.get('/', verificarToken, permitirRoles('Administrador'), handler)
function permitirRoles(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.usuario?.rol)) {
      return next(new HttpError(403, 'No tienes permiso para realizar esta acción'));
    }
    next();
  };
}

function firmarToken(usuario) {
  return jwt.sign(
    { id: usuario.IdUsuario, nombre: usuario.Nombre, rol: usuario.Rol, idArea: usuario.IdArea },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

module.exports = { verificarToken, permitirRoles, firmarToken, usuarioDesdeToken };
