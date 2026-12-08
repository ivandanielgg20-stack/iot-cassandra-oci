// Perfil de cada zona de la planta: temperatura y humedad base y su variación.
// La Caldera trabaja cerca del umbral, así que genera alertas de vez en cuando.
const PERFILES = {
  'Línea de ensamble': { temp: 26, varTemp: 3, hum: 45, varHum: 8 },
  'Almacén de producto': { temp: 22, varTemp: 2, hum: 50, varHum: 6 },
  'Sala de calderas': { temp: 33, varTemp: 4, hum: 30, varHum: 5 },
  'Cuarto frío': { temp: 4, varTemp: 1.5, hum: 80, varHum: 5 },
  'Cabina de pintura': { temp: 29, varTemp: 3, hum: 38, varHum: 7 },
};

// Sensores fijos (mismos UUID siempre, para poder consultarlos en cqlsh)
const SENSORES = [
  { sensor_id: '6f1c2b0a-1d3e-4c5f-8a9b-0c1d2e3f4a01', nombre: 'SEN-01', ubicacion: 'Línea de ensamble' },
  { sensor_id: '6f1c2b0a-1d3e-4c5f-8a9b-0c1d2e3f4a02', nombre: 'SEN-02', ubicacion: 'Almacén de producto' },
  { sensor_id: '6f1c2b0a-1d3e-4c5f-8a9b-0c1d2e3f4a03', nombre: 'SEN-03', ubicacion: 'Sala de calderas' },
  { sensor_id: '6f1c2b0a-1d3e-4c5f-8a9b-0c1d2e3f4a04', nombre: 'SEN-04', ubicacion: 'Cuarto frío' },
  { sensor_id: '6f1c2b0a-1d3e-4c5f-8a9b-0c1d2e3f4a05', nombre: 'SEN-05', ubicacion: 'Cabina de pintura' },
];

function redondear(valor) {
  return Math.round(valor * 10) / 10;
}

/**
 * Genera una lectura realista para una zona en una fecha:
 * base + ciclo del día (más calor en la tarde) + ruido aleatorio.
 */
function generarLectura(ubicacion, fecha) {
  let perfil = PERFILES[ubicacion];
  if (!perfil) {
    perfil = { temp: 25, varTemp: 3, hum: 50, varHum: 8 };
  }

  const hora = fecha.getHours() + fecha.getMinutes() / 60;
  const ciclo = Math.sin(((hora - 9) / 24) * 2 * Math.PI); // máximo alrededor de las 15:00

  const temperatura = perfil.temp + ciclo * perfil.varTemp * 0.6 + (Math.random() - 0.5) * perfil.varTemp;
  let humedad = perfil.hum - ciclo * perfil.varHum * 0.5 + (Math.random() - 0.5) * perfil.varHum;

  if (humedad < 0) {
    humedad = 0;
  } else if (humedad > 100) {
    humedad = 100;
  }

  return { temperatura: redondear(temperatura), humedad: redondear(humedad) };
}

module.exports = { SENSORES, generarLectura };
