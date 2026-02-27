const { Router } = require('express');
const {
    generateInterview,
    getUserInterviews,
    getAvailableInterviews,
    getInterviewById,
    completeInterview,
} = require('../controllers/interview.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

const router = Router();

router.use(authMiddleware);

router.post('/generate', generateInterview);
router.get('/', getUserInterviews);
router.get('/available', getAvailableInterviews);
router.get('/:id', getInterviewById);
router.patch('/:id/complete', completeInterview);

module.exports = router;
