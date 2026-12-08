// Error con código HTTP para responder 400 / 404 desde los servicios
class ErrorHttp extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUuid(valor) {
  return typeof valor === 'string' && REGEX_UUID.test(valor);
}

module.exports = { ErrorHttp, esUuid };
