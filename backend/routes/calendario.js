const express = require('express');
const verificarToken = require('../middleware/authMiddleware');
const { cargarPerfil } = require('../middleware/cargarPerfil');
const validar = require('../middleware/validar');
const esquemas = require('../validators/esquemas');
const c = require('../controllers/calendarioController');

const router = express.Router();

// /api/calendario — cualquier rol; cada uno ve solo lo que le corresponde
router.use(verificarToken, cargarPerfil);
router.get('/', validar(esquemas.calendarioConsulta, 'query'), c.listar);

module.exports = router;
