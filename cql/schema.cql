-- =====================================================================
--  Modelo de datos: Ingesta IoT con Apache Cassandra
--  Ejecutar:  cqlsh -f cql/schema.cql
-- =====================================================================

-- Keyspace de pruebas: 1 nodo, SimpleStrategy con factor de replicación 1.
-- (En producción con varios centros de datos se usaría NetworkTopologyStrategy
--  y un factor de replicación de 3.)
CREATE KEYSPACE IF NOT EXISTS iot_telemetria
  WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 1};

USE iot_telemetria;

-- Catálogo de sensores (permite recorrer los sensores sin ALLOW FILTERING)
CREATE TABLE IF NOT EXISTS iot_telemetria.sensores (  sensor_id  uuid PRIMARY KEY,
  nombre     text,
  ubicacion  text
);

-- Lecturas de telemetría
--   Partition Key : sensor_id  -> cada sensor es una partición; los datos se
--                                 reparten de forma equilibrada en el anillo
--   Clustering Key: fecha DESC -> dentro de la partición, la lectura más
--                                 reciente queda primero
CREATE TABLE IF NOT EXISTS iot_telemetria.lecturas_sensor (
  sensor_id    uuid,
  fecha        timestamp,
  ubicacion    text,
  temperatura  float,
  humedad      float,
  PRIMARY KEY ((sensor_id), fecha)
) WITH CLUSTERING ORDER BY (fecha DESC);
