const express = require('express');
const apiKeyAuth = require('../middlewares/apiKeyAuth');
const pengumpulanController = require('../controllers/pengumpulanController');

const router = express.Router();

router.put('/:submissionId', apiKeyAuth, pengumpulanController.reviewPengumpulan);
router.delete('/:submissionId', apiKeyAuth, pengumpulanController.deletePengumpulan);

module.exports = router;
