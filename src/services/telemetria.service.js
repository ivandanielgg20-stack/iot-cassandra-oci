// =====================================================================
//  Lógica de negocio: lecturas de sensores y estadísticas agregadas.
//  Todas las consultas usan la Partition Key (sensor_id), así Cassandra
//  lee una sola partición y nunca hace falta ALLOW FILTERING.
// =====================================================================
const { types } = require('cassandra-driver');
const { obtenerCliente } = require('../config/cassandra');
const { ErrorHttp, esUuid } = require('../lib/errores');

const OPCIONES = { prepare: true };

function umbralAlerta() {
  return Number(process.env.UMBRAL_ALERTA || 35);
}

function umbralAdvertencia() {
  return Number(process.env.UMBRAL_ADVERTENCIA || 30);
}

function redondear(valor) {
  if (valor === null || valor === undefined || Number.isNaN(valor)) {
    return null;
  }
  return Math.round(valor * 10) / 10;
}

// COUNT(*) llega como tipo Long del driver; se convierte a número normal
function aNumero(valor) {
  if (valor === null || valor === undefined) {
    return 0;
  }
  if (typeof valor.toNumber === 'function') {
    return valor.toNumber();
  }
  return Number(valor);
}

function estadoPorTemperatura(temperatura) {
  if (temperatura === null) {
    return 'sin_datos';
  }
  if (temperatura >= umbralAlerta()) {
    return 'alerta';
  } else if (temperatura >= umbralAdvertencia()) {
    return 'advertencia';
  }
  return 'normal';
}

// ---------------------------------------------------------------------
//  Sensores
// ---------------------------------------------------------------------

async function listarSensores() {
  const r = await obtenerCliente().execute('SELECT sensor_id, nombre, ubicacion FROM sensores');
  const sensores = [];
  for (const fila of r.rows) {
    sensores.push({ sensor_id: fila.sensor_id.toString(), nombre: fila.nombre, ubicacion: fila.ubicacion });
  }
  sensores.sort((a, b) => a.nombre.localeCompare(b.nombre));
  return sensores;
}

async function buscarSensor(sensorId) {
  const r = await obtenerCliente().execute(
    'SELECT sensor_id, nombre, ubicacion FROM sensores WHERE sensor_id = ?',
    [types.Uuid.fromString(sensorId)],
    OPCIONES,
  );
  if (r.rowLength === 0) {
    return null;
  }
  const fila = r.first();
  return { sensor_id: fila.sensor_id.toString(), nombre: fila.nombre, ubicacion: fila.ubicacion };
}

// ---------------------------------------------------------------------
//  Lecturas
// ---------------------------------------------------------------------

function validarLectura(datos) {
  const errores = {};

  if (!esUuid(datos.sensor_id)) {
    errores.sensor_id = 'Debe ser un UUID válido';
  }

  const temperatura = Number(datos.temperatura);
  if (datos.temperatura === undefined || datos.temperatura === null || datos.temperatura === '' || Number.isNaN(temperatura)) {
    errores.temperatura = 'Es obligatoria y debe ser numérica';
  } else if (temperatura < -40 || temperatura > 125) {
    errores.temperatura = 'Debe estar entre -40 y 125 °C';
  }

  const humedad = Number(datos.humedad);
  if (datos.humedad === undefined || datos.humedad === null || datos.humedad === '' || Number.isNaN(humedad)) {
    errores.humedad = 'Es obligatoria y debe ser numérica';
  } else if (humedad < 0 || humedad > 100) {
    errores.humedad = 'Debe estar entre 0 y 100 %';
  }

  let fecha = new Date();
  if (datos.fecha !== undefined) {
    fecha = new Date(datos.fecha);
    if (Number.isNaN(fecha.getTime())) {
      errores.fecha = 'Debe ser una fecha ISO 8601 válida';
    }
  }

  if (Object.keys(errores).length > 0) {
    throw new ErrorHttp(400, 'Datos inválidos', errores);
  }

  return { sensor_id: datos.sensor_id, temperatura, humedad, fecha };
}

async function insertarLectura(sensor, lectura) {
  await obtenerCliente().execute(
    'INSERT INTO lecturas_sensor (sensor_id, fecha, ubicacion, temperatura, humedad) VALUES (?, ?, ?, ?, ?)',
    [types.Uuid.fromString(sensor.sensor_id), lectura.fecha, sensor.ubicacion, lectura.temperatura, lectura.humedad],
    OPCIONES,
  );
}

/** POST /api/telemetria: registra una lectura de un sensor existente */
async function registrarLectura(datos) {
  const lectura = validarLectura(datos);
  const sensor = await buscarSensor(lectura.sensor_id);

  if (sensor === null) {
    throw new ErrorHttp(404, 'No existe un sensor con id ' + lectura.sensor_id);
  }

  await insertarLectura(sensor, lectura);

  return {
    sensor_id: sensor.sensor_id,
    nombre: sensor.nombre,
    ubicacion: sensor.ubicacion,
    fecha: lectura.fecha.toISOString(),
    temperatura: lectura.temperatura,
    humedad: lectura.humedad,
    estado: estadoPorTemperatura(lectura.temperatura),
  };
}

/** GET /api/telemetria/:sensor_id: historial reciente (lo más nuevo primero) */
async function historial(sensorId, limite) {
  if (!esUuid(sensorId)) {
    throw new ErrorHttp(400, 'El sensor_id debe ser un UUID válido');
  }

  let n = Number(limite || 30);
  if (!Number.isInteger(n) || n < 1) {
    n = 30;
  } else if (n > 500) {
    n = 500;
  }

  const sensor = await buscarSensor(sensorId);
  if (sensor === null) {
    throw new ErrorHttp(404, 'No existe un sensor con id ' + sensorId);
  }

  // Gracias a CLUSTERING ORDER BY (fecha DESC), LIMIT trae las más recientes
  const r = await obtenerCliente().execute(
    'SELECT fecha, temperatura, humedad FROM lecturas_sensor WHERE sensor_id = ? LIMIT ?',
    [types.Uuid.fromString(sensorId), n],
    OPCIONES,
  );

  const lecturas = [];
  for (const fila of r.rows) {
    lecturas.push({
      fecha: fila.fecha.toISOString(),
      temperatura: redondear(fila.temperatura),
      humedad: redondear(fila.humedad),
      estado: estadoPorTemperatura(fila.temperatura),
    });
  }

  return { sensor, total: lecturas.length, lecturas };
}

// ---------------------------------------------------------------------
//  Estadísticas
// ---------------------------------------------------------------------

/** Agregados de UNA partición (un sensor) dentro de la ventana de horas */
async function estadisticasSensor(sensor, desde) {
  const cliente = obtenerCliente();
  const id = types.Uuid.fromString(sensor.sensor_id);

  const agregado = await cliente.execute(
    'SELECT COUNT(*) AS total, AVG(temperatura) AS temp_prom, MIN(temperatura) AS temp_min, MAX(temperatura) AS temp_max, ' +
      'AVG(humedad) AS hum_prom, MIN(humedad) AS hum_min, MAX(humedad) AS hum_max ' +
      'FROM lecturas_sensor WHERE sensor_id = ? AND fecha >= ?',
    [id, desde],
    OPCIONES,
  );

  const totalHistorico = await cliente.execute('SELECT COUNT(*) AS total FROM lecturas_sensor WHERE sensor_id = ?', [id], OPCIONES);

  const ultima = await cliente.execute(
    'SELECT fecha, temperatura, humedad FROM lecturas_sensor WHERE sensor_id = ? LIMIT 1',
    [id],
    OPCIONES,
  );

  const a = agregado.first();
  const total = aNumero(a.total);

  let ultimaLectura = null;
  if (ultima.rowLength > 0) {
    const u = ultima.first();
    ultimaLectura = { fecha: u.fecha.toISOString(), temperatura: redondear(u.temperatura), humedad: redondear(u.humedad) };
  }

  let temperaturaActual = null;
  if (ultimaLectura !== null) {
    temperaturaActual = ultimaLectura.temperatura;
  }

  return {
    sensor_id: sensor.sensor_id,
    nombre: sensor.nombre,
    ubicacion: sensor.ubicacion,
    lecturas: total,
    lecturas_historico: aNumero(totalHistorico.first().total),
    temperatura: {
      promedio: total > 0 ? redondear(a.temp_prom) : null,
      minima: total > 0 ? redondear(a.temp_min) : null,
      maxima: total > 0 ? redondear(a.temp_max) : null,
    },
    humedad: {
      promedio: total > 0 ? redondear(a.hum_prom) : null,
      minima: total > 0 ? redondear(a.hum_min) : null,
      maxima: total > 0 ? redondear(a.hum_max) : null,
    },
    ultima_lectura: ultimaLectura,
    estado: estadoPorTemperatura(temperaturaActual),
  };
}

/**
 * GET /api/estadisticas: métricas consolidadas.
 * Calcula los agregados por sensor (una consulta por partición) y después
 * los combina: el promedio global se pondera por el número de lecturas.
 */
async function estadisticas(sensorId, horas) {
  let h = Number(horas || 24);
  if (!Number.isFinite(h) || h <= 0) {
    h = 24;
  } else if (h > 24 * 30) {
    h = 24 * 30;
  }
  const desde = new Date(Date.now() - h * 3600 * 1000);

  let sensores = [];
  if (sensorId) {
    if (!esUuid(sensorId)) {
      throw new ErrorHttp(400, 'El sensor_id debe ser un UUID válido');
    }
    const sensor = await buscarSensor(sensorId);
    if (sensor === null) {
      throw new ErrorHttp(404, 'No existe un sensor con id ' + sensorId);
    }
    sensores.push(sensor);
  } else {
    sensores = await listarSensores();
  }

  const porSensor = await Promise.all(sensores.map((s) => estadisticasSensor(s, desde)));

  let total = 0;
  let totalHistorico = 0;
  let sumaTemp = 0;
  let sumaHum = 0;
  let tempMin = null;
  let tempMax = null;
  let humMin = null;
  let humMax = null;
  let enAlerta = 0;
  let enAdvertencia = 0;

  for (const s of porSensor) {
    totalHistorico += s.lecturas_historico;

    if (s.estado === 'alerta') {
      enAlerta++;
    } else if (s.estado === 'advertencia') {
      enAdvertencia++;
    }

    if (s.lecturas === 0) {
      continue;
    }

    total += s.lecturas;
    sumaTemp += s.temperatura.promedio * s.lecturas;
    sumaHum += s.humedad.promedio * s.lecturas;

    if (tempMin === null || s.temperatura.minima < tempMin) {
      tempMin = s.temperatura.minima;
    }
    if (tempMax === null || s.temperatura.maxima > tempMax) {
      tempMax = s.temperatura.maxima;
    }
    if (humMin === null || s.humedad.minima < humMin) {
      humMin = s.humedad.minima;
    }
    if (humMax === null || s.humedad.maxima > humMax) {
      humMax = s.humedad.maxima;
    }
  }

  return {
    ventana_horas: h,
    umbrales: { advertencia: umbralAdvertencia(), alerta: umbralAlerta() },
    global: {
      sensores: porSensor.length,
      lecturas: total,
      lecturas_historico: totalHistorico,
      temperatura: { promedio: total > 0 ? redondear(sumaTemp / total) : null, minima: tempMin, maxima: tempMax },
      humedad: { promedio: total > 0 ? redondear(sumaHum / total) : null, minima: humMin, maxima: humMax },
      sensores_en_alerta: enAlerta,
      sensores_en_advertencia: enAdvertencia,
    },
    por_sensor: porSensor,
  };
}

module.exports = { listarSensores, buscarSensor, insertarLectura, registrarLectura, historial, estadisticas, estadoPorTemperatura };
