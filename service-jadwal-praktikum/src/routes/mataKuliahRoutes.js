const express = require('express');
const mataKuliahController = require('../controllers/mataKuliahController');

const router = express.Router();

router.get('/', mataKuliahController.listMataKuliah);
router.post('/', mataKuliahController.createMataKuliah);
router.get('/:id', mataKuliahController.getMataKuliahById);
router.put('/:id', mataKuliahController.updateMataKuliah);
router.delete('/:id', mataKuliahController.deleteMataKuliah);

module.exports = router;
