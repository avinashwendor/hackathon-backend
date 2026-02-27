const { Router } = require('express');
const { getPendingRecruiters, approveRecruiter } = require('../controllers/admin.controller');
const { authMiddleware } = require('../middleware/auth.middleware');
const { roleMiddleware } = require('../middleware/role.middleware');

const router = Router();

router.use(authMiddleware);
router.use(roleMiddleware('admin'));

router.get('/pending-recruiters', getPendingRecruiters);
router.patch('/recruiters/:id/approve', approveRecruiter);

module.exports = router;
