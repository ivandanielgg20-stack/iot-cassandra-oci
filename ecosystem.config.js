// PM2: mantiene la API y el dashboard en ejecución continua en el puerto 3000
module.exports = {
  apps: [
    {
      name: 'iot-cassandra',
      script: 'src/server.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '250M',
      env: { NODE_ENV: 'production' },
    },
  ],
};
