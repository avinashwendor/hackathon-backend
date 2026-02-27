const { Router } = require('express');
const { signup, signin, getMe } = require('../controllers/auth.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

const router = Router();

router.post('/signup', signup);
router.post('/signin', signin);
router.get('/me', authMiddleware, getMe);

module.exports = router;
