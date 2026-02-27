const { Router } = require('express');
const { uploadResume, verifyGitHub, getProfile, fillDemoData } = require('../controllers/resume.controller');
const { authMiddleware } = require('../middleware/auth.middleware');
const { upload } = require('../middleware/upload.middleware');

const router = Router();

router.use(authMiddleware);

router.get('/profile', getProfile);
router.post('/upload', upload.single('resume'), uploadResume);
router.post('/verify-github', verifyGitHub);
router.post('/demo', fillDemoData);

module.exports = router;
