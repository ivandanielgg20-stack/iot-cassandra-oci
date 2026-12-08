// =====================================================================
//  Carga inicial: crea el esquema (si no existe), registra 5 sensores y
//  genera 24 horas de historial (una lectura cada 10 min por sensor).
//  Uso:  npm run seed
// =====================================================================
require('dotenv').config();
const cassandra = require('cassandra-driver');
const fs = require('fs');
const path = require('path');
const { SENSORES, generarLectura } = require('../src/lib/simulacion');

const HORAS = 24;
const INTERVALO_MIN = 10;

async function main() {
  // Conexión sin keyspace para poder crearlo
  const cliente = new cassandra.Client({
    contactPoints: (process.env.CASSANDRA_CONTACT_POINTS || '127.0.0.1').split(','),
    localDataCenter: process.env.CASSANDRA_DATACENTER || 'datacenter1',
  });
  await cliente.connect();

  // 1. Esquema: se ejecutan las sentencias de cql/schema.cql una por una
  const cql = fs.readFileSync(path.join(__dirname, '..', 'cql', 'schema.cql'), 'utf8');
  const sentencias = cql
    .split('\n')
    .filter((linea) => !linea.trim().startsWith('--'))
    .join('\n')
    .split(';');

  for (const sentencia of sentencias) {
    const s = sentencia.trim();
    if (s === '' || s.toUpperCase().startsWith('USE ')) {
      continue;
    }
    await cliente.execute(s);
  }
  console.log('Esquema listo (keyspace iot_telemetria)');

  const opciones = { prepare: true };

  // 2. Sensores
  for (const s of SENSORES) {
    await cliente.execute(
      'INSERT INTO iot_telemetria.sensores (sensor_id, nombre, ubicacion) VALUES (?, ?, ?)',
      [cassandra.types.Uuid.fromString(s.sensor_id), s.nombre, s.ubicacion],
      opciones,
    );
  }
  console.log('Sensores registrados: ' + SENSORES.length);

  // 3. Historial
  const ahora = Date.now();
  const pasos = (HORAS * 60) / INTERVALO_MIN;
  let insertadas = 0;

  for (const s of SENSORES) {
    const pendientes = [];
    for (let i = pasos; i >= 1; i--) {
      const fecha = new Date(ahora - i * INTERVALO_MIN * 60000);
      const v = generarLectura(s.ubicacion, fecha);
      pendientes.push(
        cliente.execute(
          'INSERT INTO iot_telemetria.lecturas_sensor (sensor_id, fecha, ubicacion, temperatura, humedad) VALUES (?, ?, ?, ?, ?)',
          [cassandra.types.Uuid.fromString(s.sensor_id), fecha, s.ubicacion, v.temperatura, v.humedad],
          opciones,
        ),
      );
      // se envían en grupos de 50 para no saturar el nodo
      if (pendientes.length === 50) {
        await Promise.all(pendientes);
        insertadas += pendientes.length;
        pendientes.length = 0;
      }
    }
    await Promise.all(pendientes);
    insertadas += pendientes.length;
    console.log('  ' + s.nombre + ' (' + s.ubicacion + '): ' + pasos + ' lecturas');
  }

  console.log('Total de lecturas insertadas: ' + insertadas);
  await cliente.shutdown();
}

main().catch((e) => {
  console.error('Error en la carga inicial:', e.message);
  process.exit(1);
});
