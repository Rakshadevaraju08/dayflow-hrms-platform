const express = require('express');
const router = express.Router();
const fileController = require('../controllers/fileController');
const authenticate = require('../middleware/authMiddleware');

router.get('/:docId', authenticate, fileController.getDocumentFile);

module.exports = router;
