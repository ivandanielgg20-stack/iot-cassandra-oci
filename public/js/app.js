// =====================================================================
//  Dashboard IoT: consume la API con Fetch y se actualiza cada 10 s
// =====================================================================

const INTERVALO_MS = 10000;
const COLORES = ['#2f81f7', '#3fb950', '#f85149', '#a5d6ff', '#d29922', '#bc8cff', '#ff7b72'];

const filtroSensor = document.getElementById('filtroSensor');
const filtroHoras = document.getElementById('filtroHoras');
const btnSimular = document.getElementById('btnSimular');
const estadoConexion = document.getElementById('estadoConexion');
const tablaSensores = document.getElementById('tablaSensores');
const grafica = document.getElementById('grafica');
const leyenda = document.getElementById('leyenda');
const aviso = document.getElementById('aviso');

let sensores = [];
let umbrales = { advertencia: 30, alerta: 35 };

// ---------------------------------------------------------------------
//  Utilidades
// ---------------------------------------------------------------------

async function pedir(url, opciones) {
  const r = await fetch(url, opciones);
  let cuerpo = null;
  try {
    cuerpo = await r.json();
  } catch (e) {
    cuerpo = { message: 'Respuesta no válida del servidor' };
  }
  if (!r.ok) {
    throw new Error(cuerpo.message || 'Error ' + r.status);
  }
  return cuerpo;
}

function texto(id, valor) {
  document.getElementById(id).textContent = valor;
}

function formato(valor, sufijo) {
  if (valor === null || valor === undefined) {
    return '–';
  }
  return valor.toFixed(1) + (sufijo || '');
}

function hora(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function hace(iso) {
  const seg = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seg < 60) {
    return 'hace ' + seg + ' s';
  }
  const min = Math.round(seg / 60);
  if (min < 60) {
    return 'hace ' + min + ' min';
  }
  return 'hace ' + Math.round(min / 60) + ' h';
}

function etiquetaEstado(estado) {
  switch (estado) {
    case 'alerta':
      return 'Alerta';
    case 'advertencia':
      return 'Advertencia';
    case 'normal':
      return 'Normal';
    default:
      return 'Sin datos';
  }
}

function mostrarAviso(mensaje) {
  aviso.textContent = mensaje;
  aviso.classList.remove('oculto');
  setTimeout(() => aviso.classList.add('oculto'), 3000);
}

function conexion(ok, mensaje) {
  estadoConexion.textContent = mensaje;
  estadoConexion.className = 'conexion ' + (ok ? 'ok' : 'error');
}

// ---------------------------------------------------------------------
//  Sensores (lista desplegable)
// ---------------------------------------------------------------------

async function cargarSensores() {
  const r = await pedir('/api/sensores');
  sensores = r.data;
  for (const s of sensores) {
    const op = document.createElement('option');
    op.value = s.sensor_id;
    op.textContent = s.nombre + ' · ' + s.ubicacion;
    filtroSensor.appendChild(op);
  }
}

// ---------------------------------------------------------------------
//  KPI y tabla
// ---------------------------------------------------------------------

function pintarKpis(datos) {
  const g = datos.global;
  umbrales = datos.umbrales;

  texto('kpiTemp', formato(g.temperatura.promedio));
  texto('kpiTempMin', formato(g.temperatura.minima, ' °C'));
  texto('kpiTempMax', formato(g.temperatura.maxima, ' °C'));
  texto('kpiHum', formato(g.humedad.promedio));
  texto('kpiHumMin', formato(g.humedad.minima, ' %'));
  texto('kpiHumMax', formato(g.humedad.maxima, ' %'));
  texto('kpiLecturas', g.lecturas.toLocaleString('es-MX'));
  texto('kpiHistorico', g.lecturas_historico.toLocaleString('es-MX'));
  texto('kpiAlertas', String(g.sensores_en_alerta));
  texto('kpiSensores', ' / ' + g.sensores);
  texto('kpiUmbral', umbrales.alerta + ' °C');
  texto('kpiUmbralAdv', umbrales.advertencia + ' °C');

  const caja = document.getElementById('kpiAlertasCaja');
  if (g.sensores_en_alerta > 0) {
    caja.classList.add('alerta');
  } else {
    caja.classList.remove('alerta');
  }
}

function celda(fila, contenido, clase) {
  const td = document.createElement('td');
  td.textContent = contenido;
  if (clase) {
    td.className = clase;
  }
  fila.appendChild(td);
  return td;
}

function pintarTabla(porSensor) {
  tablaSensores.innerHTML = '';

  if (porSensor.length === 0) {
    const tr = document.createElement('tr');
    const td = celda(tr, 'No hay sensores registrados', 'vacio');
    td.colSpan = 9;
    tablaSensores.appendChild(tr);
    return;
  }

  for (const s of porSensor) {
    const tr = document.createElement('tr');
    tr.title = 'Ver solo este sensor';
    tr.addEventListener('click', () => {
      filtroSensor.value = s.sensor_id;
      actualizar();
    });

    celda(tr, s.nombre, 'sensor');
    celda(tr, s.ubicacion);

    let tempActual = null;
    let humActual = null;
    let ultima = '–';
    if (s.ultima_lectura) {
      tempActual = s.ultima_lectura.temperatura;
      humActual = s.ultima_lectura.humedad;
      ultima = hora(s.ultima_lectura.fecha) + ' (' + hace(s.ultima_lectura.fecha) + ')';
    }

    let claseTemp = 'num';
    if (s.estado === 'alerta') {
      claseTemp = 'num temp-alerta';
    } else if (s.estado === 'advertencia') {
      claseTemp = 'num temp-advertencia';
    }

    celda(tr, formato(tempActual, ' °C'), claseTemp);
    celda(tr, formato(humActual, ' %'), 'num');
    celda(tr, formato(s.temperatura.promedio, ' °C'), 'num');
    celda(tr, formato(s.temperatura.minima) + ' / ' + formato(s.temperatura.maxima), 'num');
    celda(tr, s.lecturas.toLocaleString('es-MX'), 'num');
    celda(tr, ultima);

    const tdEstado = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'badge ' + s.estado;
    badge.textContent = etiquetaEstado(s.estado);
    tdEstado.appendChild(badge);
    tr.appendChild(tdEstado);

    tablaSensores.appendChild(tr);
  }
}

// ---------------------------------------------------------------------
//  Gráfica de líneas en SVG (sin librerías)
// ---------------------------------------------------------------------

function pintarGrafica(series) {
  const ancho = grafica.clientWidth || 900;
  const alto = 280;
  const m = { izq: 44, der: 16, arr: 12, aba: 28 };

  let minY = umbrales.alerta;
  let maxY = umbrales.alerta;
  let minX = Infinity;
  let maxX = -Infinity;

  for (const serie of series) {
    for (const p of serie.puntos) {
      if (p.y < minY) { minY = p.y; }
      if (p.y > maxY) { maxY = p.y; }
      if (p.x < minX) { minX = p.x; }
      if (p.x > maxX) { maxX = p.x; }
    }
  }

  if (minX === Infinity) {
    grafica.innerHTML = '<p class="vacio">Sin lecturas en el periodo</p>';
    leyenda.innerHTML = '';
    return;
  }

  minY = Math.floor(minY - 2);
  maxY = Math.ceil(maxY + 2);
  if (maxX === minX) {
    maxX = minX + 1;
  }

  function x(v) { return m.izq + ((v - minX) / (maxX - minX)) * (ancho - m.izq - m.der); }
  function y(v) { return m.arr + (1 - (v - minY) / (maxY - minY)) * (alto - m.arr - m.aba); }

  let svg = '<svg viewBox="0 0 ' + ancho + ' ' + alto + '" preserveAspectRatio="none">';

  // líneas guía del eje Y
  const pasos = 5;
  for (let i = 0; i <= pasos; i++) {
    const valor = minY + ((maxY - minY) * i) / pasos;
    const py = y(valor);
    svg += '<line x1="' + m.izq + '" x2="' + (ancho - m.der) + '" y1="' + py + '" y2="' + py + '" stroke="#2a3240" />';
    svg += '<text x="' + (m.izq - 8) + '" y="' + (py + 4) + '" fill="#8b98a9" font-size="11" text-anchor="end">' + valor.toFixed(0) + '°</text>';
  }

  // umbral de alerta
  const yu = y(umbrales.alerta);
  svg += '<line x1="' + m.izq + '" x2="' + (ancho - m.der) + '" y1="' + yu + '" y2="' + yu + '" stroke="#f85149" stroke-dasharray="6 5" />';
  svg += '<text x="' + (ancho - m.der) + '" y="' + (yu - 6) + '" fill="#f85149" font-size="11" text-anchor="end">Umbral ' + umbrales.alerta + ' °C</text>';

  // eje X: hora de inicio y fin
  svg += '<text x="' + m.izq + '" y="' + (alto - 6) + '" fill="#8b98a9" font-size="11">' + hora(new Date(minX).toISOString()) + '</text>';
  svg += '<text x="' + (ancho - m.der) + '" y="' + (alto - 6) + '" fill="#8b98a9" font-size="11" text-anchor="end">' + hora(new Date(maxX).toISOString()) + '</text>';

  // series
  let htmlLeyenda = '';
  for (let i = 0; i < series.length; i++) {
    const serie = series[i];
    const color = COLORES[i % COLORES.length];
    let d = '';
    for (let j = 0; j < serie.puntos.length; j++) {
      const p = serie.puntos[j];
      d += (j === 0 ? 'M' : 'L') + x(p.x).toFixed(1) + ' ' + y(p.y).toFixed(1) + ' ';
    }
    svg += '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2" vector-effect="non-scaling-stroke" />';
    htmlLeyenda += '<span><i style="background:' + color + '"></i>' + serie.nombre + '</span>';
  }

  svg += '</svg>';
  grafica.innerHTML = svg;
  leyenda.innerHTML = htmlLeyenda;
}

async function cargarGrafica() {
  const elegido = filtroSensor.value;
  const lista = [];
  for (const s of sensores) {
    if (elegido === '' || s.sensor_id === elegido) {
      lista.push(s);
    }
  }

  const respuestas = await Promise.all(lista.map((s) => pedir('/api/telemetria/' + s.sensor_id + '?limite=60')));

  const series = [];
  for (const r of respuestas) {
    const puntos = [];
    // la API las regresa de la más nueva a la más vieja; se invierten para graficar
    for (let i = r.data.lecturas.length - 1; i >= 0; i--) {
      const l = r.data.lecturas[i];
      puntos.push({ x: new Date(l.fecha).getTime(), y: l.temperatura });
    }
    series.push({ nombre: r.data.sensor.nombre, puntos });
  }

  pintarGrafica(series);
}

// ---------------------------------------------------------------------
//  Ciclo de actualización
// ---------------------------------------------------------------------

async function actualizar() {
  try {
    let url = '/api/estadisticas?horas=' + filtroHoras.value;
    if (filtroSensor.value !== '') {
      url += '&sensor_id=' + filtroSensor.value;
    }
    const r = await pedir(url);
    pintarKpis(r.data);
    pintarTabla(r.data.por_sensor);
    await cargarGrafica();
    texto('actualizado', 'Actualizado ' + hora(new Date().toISOString()) + ' · cada ' + INTERVALO_MS / 1000 + ' s');
    conexion(true, '● En vivo');
  } catch (e) {
    conexion(false, 'Sin conexión');
    mostrarAviso(e.message);
  }
}

btnSimular.addEventListener('click', async () => {
  btnSimular.disabled = true;
  try {
    const r = await pedir('/api/telemetria/simular', { method: 'POST' });
    mostrarAviso(r.message);
    await actualizar();
  } catch (e) {
    mostrarAviso(e.message);
  } finally {
    btnSimular.disabled = false;
  }
});

filtroSensor.addEventListener('change', actualizar);
filtroHoras.addEventListener('change', actualizar);
window.addEventListener('resize', () => cargarGrafica().catch(() => {}));

async function iniciar() {
  try {
    await cargarSensores();
  } catch (e) {
    conexion(false, 'Sin conexión');
    mostrarAviso(e.message);
  }
  await actualizar();
  setInterval(actualizar, INTERVALO_MS);
}

iniciar();
