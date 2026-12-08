const servicio = require('../services/telemetria.service');
const { simularRonda } = require('../services/simulador.service');

// GET /api/sensores
async function sensores(req, res, next) {
  try {
    const data = await servicio.listarSensores();
    res.status(200).json({ status: 'success', total: data.length, data });
  } catch (e) {
    next(e);
  }
}

// POST /api/telemetria
async function registrar(req, res, next) {
  try {
    const data = await servicio.registrarLectura(req.body || {});
    res.status(201).json({ status: 'success', message: 'Lectura registrada', data });
  } catch (e) {
    next(e);
  }
}

// POST /api/telemetria/simular  -> una lectura nueva por cada sensor
async function simular(req, res, next) {
  try {
    const data = await simularRonda();
    res.status(201).json({ status: 'success', message: 'Se simularon ' + data.length + ' lecturas', data });
  } catch (e) {
    next(e);
  }
}

// GET /api/telemetria/:sensor_id?limite=30
async function historial(req, res, next) {
  try {
    const data = await servicio.historial(req.params.sensor_id, req.query.limite);
    res.status(200).json({ status: 'success', data });
  } catch (e) {
    next(e);
  }
}

// GET /api/estadisticas?sensor_id=...&horas=24
async function estadisticas(req, res, next) {
  try {
    const data = await servicio.estadisticas(req.query.sensor_id, req.query.horas);
    res.status(200).json({ status: 'success', data });
  } catch (e) {
    next(e);
  }
}

module.exports = { sensores, registrar, simular, historial, estadisticas };
