const { Router } = require('express');
const {
    createRecruiterProfile,
    getRecruiterProfile,
    createJob,
    getRecruiterJobs,
    getCandidates,
    getCandidateTrustScore,
    getJobMatches,
    sendCandidateEmail,
} = require('../controllers/recruiter.controller');
const { authMiddleware } = require('../middleware/auth.middleware');
const { roleMiddleware } = require('../middleware/role.middleware');

const router = Router();

router.use(authMiddleware);
router.use(roleMiddleware('recruiter', 'admin'));

router.post('/profile', createRecruiterProfile);
router.get('/profile', getRecruiterProfile);
router.post('/jobs', createJob);
router.get('/jobs', getRecruiterJobs);
router.get('/jobs/:jobId/matches', getJobMatches);
router.get('/candidates', getCandidates);
router.get('/candidates/:id/trust', getCandidateTrustScore);
router.post('/send-email', sendCandidateEmail);

module.exports = router;

