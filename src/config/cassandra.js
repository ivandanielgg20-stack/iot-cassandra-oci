// Conexión única a Cassandra con el driver oficial (cassandra-driver)
const cassandra = require('cassandra-driver');

let client = null;

async function conectar() {
  if (client !== null) {
    return client;
  }

  const puntos = (process.env.CASSANDRA_CONTACT_POINTS || '127.0.0.1').split(',');

  client = new cassandra.Client({
    contactPoints: puntos,
    localDataCenter: process.env.CASSANDRA_DATACENTER || 'datacenter1',
    keyspace: process.env.CASSANDRA_KEYSPACE || 'iot_telemetria',
  });

  await client.connect();
  console.log('Conectado a Cassandra (' + puntos.join(', ') + ')');
  return client;
}

function obtenerCliente() {
  if (client === null) {
    throw new Error('La conexión a Cassandra no se ha inicializado');
  }
  return client;
}

async function cerrar() {
  if (client !== null) {
    await client.shutdown();
    client = null;
  }
}

module.exports = { conectar, obtenerCliente, cerrar };
