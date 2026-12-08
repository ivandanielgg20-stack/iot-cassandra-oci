const path = require('path');
const express = require('express');
const rutasApi = require('./routes/api.routes');
const { noEncontrado, manejadorErrores } = require('./middlewares/errores');

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/api', rutasApi);
app.use('/api', noEncontrado);
app.use(manejadorErrores);

module.exports = app;
