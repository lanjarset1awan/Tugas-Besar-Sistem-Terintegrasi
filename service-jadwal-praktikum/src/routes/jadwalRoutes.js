const express = require('express');
const jadwalController = require('../controllers/jadwalController');

const router = express.Router();

router.post('/sync-all', jadwalController.syncAllPendingJadwal);
router.get('/', jadwalController.listJadwal);
router.post('/', jadwalController.createJadwal);
router.get('/:id', jadwalController.getJadwalById);
router.put('/:id', jadwalController.updateJadwal);
router.delete('/:id', jadwalController.deleteJadwal);
router.post('/:id/sync', jadwalController.retrySyncJadwal);
router.put('/:id/webhook-tugas', jadwalController.receiveWebhookTugas);

module.exports = router;
