const { Router } = require('express');
const c = require('../controllers/telemetria.controller');

const router = Router();

router.get('/sensores', c.sensores);
router.post('/telemetria/simular', c.simular);
router.post('/telemetria', c.registrar);
router.get('/telemetria/:sensor_id', c.historial);
router.get('/estadisticas', c.estadisticas);

module.exports = router;
