const Feedback = require('../models/Feedback');
const Interview = require('../models/Interview');
const { generateFeedback: generateFeedbackAI } = require('../services/openai.service');

/**
 * POST /api/feedback
 * Generate AI-powered feedback from interview transcript.
 * Mirrors the reference's createFeedback action.
 */
async function createFeedback(req, res, next) {
    try {
        const { interviewId, transcript } = req.body;
        const userId = req.user._id;

        if (!interviewId) {
            return res.status(400).json({ success: false, message: 'Interview ID is required' });
        }

        const interview = await Interview.findById(interviewId);
        if (!interview) {
            return res.status(404).json({ success: false, message: 'Interview not found' });
        }

        // Use provided transcript or fall back to the interview's saved transcript
        const transcriptData = transcript || interview.transcript;
        if (!transcriptData || transcriptData.length === 0) {
            return res.status(400).json({ success: false, message: 'No transcript available to analyze' });
        }

        // Generate AI feedback
        const feedbackData = await generateFeedbackAI(transcriptData);

        // Upsert feedback — update if already exists for this interview+user
        const feedback = await Feedback.findOneAndUpdate(
            { interviewId, userId },
            {
                interviewId,
                userId,
                totalScore: feedbackData.totalScore,
                categoryScores: feedbackData.categoryScores,
                strengths: feedbackData.strengths,
                areasForImprovement: feedbackData.areasForImprovement,
                finalAssessment: feedbackData.finalAssessment,
            },
            { new: true, upsert: true, runValidators: true }
        );

        res.status(201).json({ success: true, data: { feedback } });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/feedback/interview/:interviewId
 * Get feedback for a specific interview and current user.
 */
async function getFeedbackByInterviewId(req, res, next) {
    try {
        const { interviewId } = req.params;
        const userId = req.user._id;

        const feedback = await Feedback.findOne({ interviewId, userId }).lean();

        if (!feedback) {
            return res.status(404).json({ success: false, message: 'Feedback not found' });
        }

        res.json({ success: true, data: { feedback } });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/feedback/user
 * Get all feedback for the current user (for analytics).
 */
async function getUserFeedback(req, res, next) {
    try {
        const feedbacks = await Feedback.find({ userId: req.user._id })
            .sort({ createdAt: -1 })
            .populate('interviewId', 'role type techstack level')
            .lean();

        res.json({ success: true, data: { feedbacks } });
    } catch (error) {
        next(error);
    }
}

module.exports = { createFeedback, getFeedbackByInterviewId, getUserFeedback };
