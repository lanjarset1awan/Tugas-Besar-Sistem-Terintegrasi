const express = require('express');
const syncLogController = require('../controllers/syncLogController');

const router = express.Router();

router.get('/', syncLogController.listSyncLogs);

module.exports = router;
