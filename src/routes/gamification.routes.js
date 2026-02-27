const express = require('express');
const { authMiddleware } = require('../middleware/auth.middleware');
const { getLoginReward } = require('../services/gamification.service');

const router = express.Router();

/**
 * POST /api/gamification/login-reward
 * Called once per session on dashboard load.
 * Updates streak, evaluates badges, returns data for the daily pop-up.
 */
router.post('/login-reward', authMiddleware, async (req, res, next) => {
    try {
        const result = await getLoginReward(req.user._id);
        res.json({ success: true, data: result });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
