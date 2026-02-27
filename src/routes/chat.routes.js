const express = require('express');
const { authMiddleware } = require('../middleware/auth.middleware');
const { sendMessage } = require('../controllers/chatbot.controller');

const router = express.Router();

// All chat routes require authentication
router.use(authMiddleware);

router.post('/', sendMessage);

module.exports = router;
