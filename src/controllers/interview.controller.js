const Interview = require('../models/Interview');
const User = require('../models/User');
const { generateInterviewQuestions, getRandomCoverImage } = require('../services/openai.service');
const { updateStreak, evaluateBadges } = require('../services/gamification.service');

/**
 * POST /api/interviews/generate
 * Generate interview questions via OpenAI and create a new interview.
 * Mirrors the reference's /api/vapi/generate route.
 */
async function generateInterview(req, res, next) {
    try {
        const { role, level = 'Mid', techstack, type = 'Mixed', amount = 5 } = req.body;
        const userId = req.user._id;

        if (!role || !techstack) {
            return res.status(400).json({ success: false, message: 'Role and techstack are required' });
        }

        const techstackArray = Array.isArray(techstack)
            ? techstack
            : techstack.split(',').map((t) => t.trim());

        // Fetch user's resume data for personalized questions
        const user = await User.findById(userId).select('resumeData').lean();
        const resumeContext = user?.resumeData
            ? {
                skills: user.resumeData.skills || [],
                experience: user.resumeData.experience || [],
                summary: user.resumeData.summary || '',
                yearsOfExperience: user.resumeData.yearsOfExperience || 0,
            }
            : null;

        const questions = await generateInterviewQuestions({
            role,
            level,
            techstack: techstackArray.join(', '),
            type,
            amount,
            resumeContext,
        });

        const interview = await Interview.create({
            userId,
            role,
            type,
            level,
            techstack: techstackArray,
            questions,
            status: 'pending',
            finalized: true,
            coverImage: getRandomCoverImage(),
        });

        res.status(201).json({ success: true, data: { interview } });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/interviews
 * List the current user's interviews, sorted by newest first.
 */
async function getUserInterviews(req, res, next) {
    try {
        const interviews = await Interview.find({ userId: req.user._id })
            .sort({ createdAt: -1 })
            .lean();

        res.json({ success: true, data: { interviews } });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/interviews/available
 * List other users' finalized interviews (community interviews).
 */
async function getAvailableInterviews(req, res, next) {
    try {
        const limit = parseInt(req.query.limit, 10) || 20;

        const interviews = await Interview.find({
            finalized: true,
            userId: { $ne: req.user._id },
        })
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        res.json({ success: true, data: { interviews } });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/interviews/:id
 * Get a single interview by ID.
 */
async function getInterviewById(req, res, next) {
    try {
        const interview = await Interview.findById(req.params.id).lean();

        if (!interview) {
            return res.status(404).json({ success: false, message: 'Interview not found' });
        }

        res.json({ success: true, data: { interview } });
    } catch (error) {
        next(error);
    }
}

/**
 * PATCH /api/interviews/:id/complete
 * Mark an interview as completed and save transcript + proctoring data.
 * Also updates the user's streak and evaluates badges.
 */
async function completeInterview(req, res, next) {
    try {
        const { transcript, proctoring } = req.body;

        const interview = await Interview.findById(req.params.id);
        if (!interview) {
            return res.status(404).json({ success: false, message: 'Interview not found' });
        }

        if (transcript && Array.isArray(transcript)) {
            interview.transcript = transcript;
        }

        if (proctoring) {
            interview.proctoring = {
                tabSwitchCount: proctoring.tabSwitchCount || 0,
                gazeWarnings: proctoring.gazeWarnings || 0,
            };
        }

        interview.status = 'completed';
        await interview.save();

        // Update streak and check for new badges
        await updateStreak(interview.userId);
        const newBadges = await evaluateBadges(interview.userId);

        res.json({ success: true, data: { interview, newBadges } });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    generateInterview,
    getUserInterviews,
    getAvailableInterviews,
    getInterviewById,
    completeInterview,
};
