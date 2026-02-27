const User = require('../models/User');
const Interview = require('../models/Interview');
const Feedback = require('../models/Feedback');
const { parseResume, normalizeSkills } = require('../services/openai.service');
const { scrapeGitHubProfile } = require('../services/scraper.service');
const { compareResumeWithGitHub } = require('../services/openai.service');
const { evaluateBadges } = require('../services/gamification.service');

/**
 * POST /api/resume/upload
 * Upload a PDF resume and parse it using OpenAI.
 * Also normalizes skills for smart matching and evaluates badges.
 */
async function uploadResume(req, res, next) {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'PDF file is required' });
        }

        const resumeText = req.file.buffer.toString('utf-8');
        const parsedData = await parseResume(resumeText);

        // Normalize skills for smart matching
        const normalizedSkills = await normalizeSkills(parsedData.skills || []);

        // Save parsed resume data to the user profile
        await User.findByIdAndUpdate(req.user._id, {
            resumeData: {
                skills: parsedData.skills || [],
                normalizedSkills,
                experience: (parsedData.experience || []).map((e) => `${e.title} at ${e.company}`),
                education: (parsedData.education || []).map((e) => `${e.degree} - ${e.institution}`),
                summary: parsedData.summary || '',
                topLanguages: parsedData.topLanguages || [],
                yearsOfExperience: parsedData.yearsOfExperience || 0,
                parsedName: parsedData.name || '',
                parsedEmail: parsedData.email || '',
            },
        });

        // Evaluate badges after resume upload
        const newBadges = await evaluateBadges(req.user._id);

        res.json({
            success: true,
            message: 'Resume parsed and saved',
            data: { parsedResume: parsedData, normalizedSkills, newBadges },
        });
    } catch (error) {
        next(error);
    }
}

/**
 * POST /api/resume/verify-github
 * Cross-reference the user's resume data with their GitHub profile.
 */
async function verifyGitHub(req, res, next) {
    try {
        const { githubUsername } = req.body;

        if (!githubUsername) {
            return res.status(400).json({ success: false, message: 'GitHub username is required' });
        }

        const user = await User.findById(req.user._id).lean();
        if (!user.resumeData || !user.resumeData.skills || user.resumeData.skills.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Upload and parse your resume first before GitHub verification',
            });
        }

        const githubData = await scrapeGitHubProfile(githubUsername);

        if (!githubData.exists) {
            return res.status(404).json({ success: false, message: 'GitHub profile not found' });
        }

        const analysis = await compareResumeWithGitHub(user.resumeData, githubData);

        await User.findByIdAndUpdate(req.user._id, {
            githubURL: `https://github.com/${githubUsername}`,
            trustScore: analysis.consistencyScore || 0,
        });

        // Evaluate badges after github verification
        const newBadges = await evaluateBadges(req.user._id);

        res.json({
            success: true,
            data: { githubData, analysis, newBadges },
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/resume/profile
 * Get the current user's full profile data (resume, badges, trust score).
 */
async function getProfile(req, res, next) {
    try {
        const user = await User.findById(req.user._id)
            .select('name email resumeData githubURL linkedinURL trustScore badges profileURL role createdAt')
            .lean();

        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Get interview stats
        const interviews = await Interview.find({ userId: req.user._id }).lean();
        const feedbacks = await Feedback.find({ userId: req.user._id }).lean();

        const stats = {
            totalInterviews: interviews.length,
            completedInterviews: interviews.filter((iv) => iv.status === 'completed').length,
            averageScore: feedbacks.length > 0
                ? Math.round(feedbacks.reduce((s, f) => s + f.totalScore, 0) / feedbacks.length)
                : 0,
            highestScore: feedbacks.length > 0 ? Math.max(...feedbacks.map((f) => f.totalScore)) : 0,
        };

        res.json({
            success: true,
            data: { user, stats },
        });
    } catch (error) {
        next(error);
    }
}

/**
 * POST /api/resume/demo
 * Fill the user's profile with realistic demo data.
 * Skips LLM calls — hardcoded normalized slugs for speed.
 */
async function fillDemoData(req, res, next) {
    try {
        const demoResume = {
            skills: ['React', 'Node.js', 'TypeScript', 'Python', 'MongoDB', 'PostgreSQL', 'Docker', 'AWS', 'GraphQL', 'Redis'],
            normalizedSkills: ['react', 'nodejs', 'typescript', 'python', 'mongodb', 'postgresql', 'docker', 'aws', 'graphql', 'redis'],
            experience: [
                'Senior Frontend Engineer at TechCorp (2022-Present)',
                'Full-Stack Developer at StartupHub (2020-2022)',
                'Junior Developer at WebAgency (2019-2020)',
            ],
            education: [
                'B.S. Computer Science - Stanford University (2019)',
            ],
            summary: 'Full-stack developer with 4+ years of experience building scalable web applications. Passionate about clean code, system design, and developer experience.',
            topLanguages: ['JavaScript', 'TypeScript', 'Python', 'Go'],
            yearsOfExperience: 4,
            parsedName: req.user.name || 'Demo User',
            parsedEmail: req.user.email || 'demo@example.com',
        };

        await User.findByIdAndUpdate(req.user._id, {
            resumeData: demoResume,
            githubURL: 'https://github.com/demo-user',
            trustScore: 78,
        });

        const newBadges = await evaluateBadges(req.user._id);

        res.json({
            success: true,
            message: 'Demo profile populated',
            data: { parsedResume: demoResume, newBadges },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { uploadResume, verifyGitHub, getProfile, evaluateBadges, fillDemoData };
