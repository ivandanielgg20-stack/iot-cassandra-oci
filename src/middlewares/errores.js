const { ErrorHttp } = require('../lib/errores');

function noEncontrado(req, res) {
  res.status(404).json({ status: 'error', message: 'Ruta no encontrada: ' + req.method + ' ' + req.originalUrl });
}

// eslint-disable-next-line no-unused-vars
function manejadorErrores(err, req, res, next) {
  if (err instanceof ErrorHttp) {
    const cuerpo = { status: 'error', message: err.message };
    if (err.errors) {
      cuerpo.errors = err.errors;
    }
    return res.status(err.status).json(cuerpo);
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ status: 'error', message: 'El cuerpo de la petición no es un JSON válido' });
  }
  console.error(err);
  res.status(500).json({ status: 'error', message: 'Error interno del servidor' });
}

module.exports = { noEncontrado, manejadorErrores };
