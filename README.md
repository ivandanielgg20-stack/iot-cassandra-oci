# Ingesta IoT y Dashboard Web con Apache Cassandra en OCI

Sensores IoT de una planta industrial envían lecturas de **temperatura** y **humedad**. Las lecturas se guardan en **Apache Cassandra**, una API en **Node.js + Express** (driver oficial `cassandra-driver`) calcula estadísticas, y un **dashboard** en HTML, CSS y JavaScript las muestra en tiempo real.

- **Dashboard:** `http://<IP_PUBLICA_OCI>:3000`
- **Keyspace:** `iot_telemetria` · **Tablas:** `sensores`, `lecturas_sensor`

## Modelo de datos (CQL)

```sql
CREATE TABLE lecturas_sensor (
  sensor_id uuid, fecha timestamp, ubicacion text, temperatura float, humedad float,
  PRIMARY KEY ((sensor_id), fecha)
) WITH CLUSTERING ORDER BY (fecha DESC);
```

- **Partition Key `sensor_id`:** cada sensor es una partición; los datos se reparten de forma equilibrada en el anillo y cada consulta lee una sola partición.
- **Clustering Key `fecha DESC`:** dentro de la partición, la lectura más reciente queda primero, así `LIMIT n` devuelve el historial reciente sin ordenar.
- **Tabla `sensores`:** catálogo para recorrer los sensores sin `ALLOW FILTERING`.

## Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/sensores` | Lista de sensores |
| POST | `/api/telemetria` | Registra una lectura `{sensor_id, temperatura, humedad, fecha?}` |
| POST | `/api/telemetria/simular` | Simula una lectura nueva por sensor |
| GET | `/api/telemetria/:sensor_id?limite=30` | Historial reciente del sensor |
| GET | `/api/estadisticas?sensor_id=&horas=24` | Promedios, mínimos, máximos, recuentos y alertas |

## Estructura

```
src/
├── server.js                    # Conecta a Cassandra, arranca en 0.0.0.0:3000 y el simulador
├── app.js                       # Express: JSON, estáticos, rutas, errores
├── config/cassandra.js          # Cliente del driver oficial
├── services/telemetria.service.js  # Consultas CQL y cálculo de estadísticas
├── services/simulador.service.js   # Lecturas simuladas cada N segundos
├── controllers/ · routes/ · middlewares/ · lib/
public/                          # Dashboard (index.html, css, js con Fetch API)
cql/schema.cql                   # Keyspace y tablas
scripts/seed.js                  # Sensores + 24 h de historial
```

## Ejecución

```bash
npm install
cp .env.example .env
cqlsh -f cql/schema.cql
npm run seed
pm2 start ecosystem.config.js   # o: npm start
```

Autor: Iván Daniel García García
