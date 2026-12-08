// Simulador de sensores: genera una lectura por sensor (en cada "ronda")
const servicio = require('./telemetria.service');
const { generarLectura } = require('../lib/simulacion');

async function simularRonda() {
  const sensores = await servicio.listarSensores();
  const ahora = new Date();
  const resultado = [];

  for (const sensor of sensores) {
    const valores = generarLectura(sensor.ubicacion, ahora);
    const lectura = { fecha: ahora, temperatura: valores.temperatura, humedad: valores.humedad };
    await servicio.insertarLectura(sensor, lectura);
    resultado.push({
      sensor_id: sensor.sensor_id,
      nombre: sensor.nombre,
      ubicacion: sensor.ubicacion,
      fecha: ahora.toISOString(),
      temperatura: valores.temperatura,
      humedad: valores.humedad,
      estado: servicio.estadoPorTemperatura(valores.temperatura),
    });
  }

  return resultado;
}

let temporizador = null;

/** Inserta lecturas automáticamente cada N segundos (si SIMULADOR=true) */
function iniciarSimulador() {
  if (process.env.SIMULADOR !== 'true') {
    return;
  }
  const segundos = Number(process.env.SIMULADOR_SEGUNDOS || 10);
  temporizador = setInterval(() => {
    simularRonda().catch((e) => console.error('Simulador:', e.message));
  }, segundos * 1000);
  console.log('Simulador activo: una lectura por sensor cada ' + segundos + ' s');
}

function detenerSimulador() {
  if (temporizador !== null) {
    clearInterval(temporizador);
    temporizador = null;
  }
}

module.exports = { simularRonda, iniciarSimulador, detenerSimulador };
