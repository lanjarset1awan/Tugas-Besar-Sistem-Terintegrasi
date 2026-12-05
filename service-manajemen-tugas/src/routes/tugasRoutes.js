const express = require('express');
const apiKeyAuth = require('../middlewares/apiKeyAuth');
const tugasController = require('../controllers/tugasController');
const pengumpulanController = require('../controllers/pengumpulanController');

const router = express.Router();

// Endpoint statis & integrasi by-jadwal harus berada sebelum /:id
router.get('/statistik', tugasController.getStatistik);
router.get('/by-jadwal/:jadwalId', tugasController.getTugasByJadwalId);
router.put('/by-jadwal/:jadwalId', apiKeyAuth, tugasController.updateTugasByJadwalId);
router.delete('/by-jadwal/:jadwalId', apiKeyAuth, tugasController.deleteTugasByJadwalId);

// Endpoint CRUD utama tugas
router.get('/', tugasController.listTugas);
router.post('/', apiKeyAuth, tugasController.createTugas);
router.get('/:id', tugasController.getTugasById);
router.put('/:id', apiKeyAuth, tugasController.updateTugas);
router.delete('/:id', apiKeyAuth, tugasController.deleteTugas);

// Nested pengumpulan per tugas
router.get('/:tugasId/pengumpulan', pengumpulanController.listPengumpulanByTugas);
router.post('/:tugasId/pengumpulan', apiKeyAuth, pengumpulanController.submitPengumpulan);

module.exports = router;
