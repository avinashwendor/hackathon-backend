const { Router } = require('express');
const { createFeedback, getFeedbackByInterviewId, getUserFeedback } = require('../controllers/feedback.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

const router = Router();

router.use(authMiddleware);

router.post('/', createFeedback);
router.get('/user', getUserFeedback);
router.get('/interview/:interviewId', getFeedbackByInterviewId);

module.exports = router;
