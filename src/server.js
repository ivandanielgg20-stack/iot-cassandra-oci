require('dotenv').config();
const app = require('./app');
const { conectar, cerrar } = require('./config/cassandra');
const { iniciarSimulador, detenerSimulador } = require('./services/simulador.service');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

async function iniciar() {
  try {
    await conectar();
  } catch (e) {
    console.error('No se pudo conectar a Cassandra:', e.message);
    process.exit(1);
  }

  app.listen(PORT, HOST, () => {
    console.log('Dashboard IoT escuchando en http://' + HOST + ':' + PORT);
  });

  iniciarSimulador();
}

async function apagar() {
  detenerSimulador();
  await cerrar();
  process.exit(0);
}

process.on('SIGINT', apagar);
process.on('SIGTERM', apagar);

iniciar();
