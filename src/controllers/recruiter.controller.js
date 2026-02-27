const RecruiterProfile = require('../models/RecruiterProfile');
const Job = require('../models/Job');
const User = require('../models/User');
const Interview = require('../models/Interview');
const Feedback = require('../models/Feedback');
const { verifyCompanyDomain, scrapeGitHubProfile } = require('../services/scraper.service');
const { compareResumeWithGitHub, normalizeSkills } = require('../services/openai.service');
const { sendHireEmail } = require('../services/email.service');

/**
 * POST /api/recruiter/profile
 * Create a recruiter profile and trigger background company verification.
 */
async function createRecruiterProfile(req, res, next) {
    try {
        const { companyName, companyDomain } = req.body;
        const userId = req.user._id;

        if (!companyName || !companyDomain) {
            return res.status(400).json({ success: false, message: 'Company name and domain are required' });
        }

        const existing = await RecruiterProfile.findOne({ userId });
        if (existing) {
            return res.status(409).json({ success: false, message: 'Recruiter profile already exists' });
        }

        // Run domain verification
        const verificationResult = await verifyCompanyDomain(companyDomain);

        const needsApproval = verificationResult.trustScore < 50;

        const profile = await RecruiterProfile.create({
            userId,
            companyName,
            companyDomain,
            companyVerified: verificationResult.trustScore >= 50,
            domainTrustScore: verificationResult.trustScore,
            adminApproved: !needsApproval,
            verificationDetails: {
                hasValidWebsite: verificationResult.hasValidWebsite,
                hasContactInfo: verificationResult.hasContactInfo,
                hasSocialPresence: verificationResult.hasSocialPresence,
                pageTitle: verificationResult.pageTitle,
                checkedAt: new Date(),
            },
        });



        res.status(201).json({
            success: true,
            data: { profile },
            message: needsApproval
                ? 'Profile created. Your account is pending admin approval due to low domain trust score.'
                : 'Profile created and verified successfully.',
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/recruiter/profile
 * Get the current recruiter's profile.
 */
async function getRecruiterProfile(req, res, next) {
    try {
        const profile = await RecruiterProfile.findOne({ userId: req.user._id }).lean();

        if (!profile) {
            return res.status(404).json({ success: false, message: 'Recruiter profile not found' });
        }

        res.json({ success: true, data: { profile } });
    } catch (error) {
        next(error);
    }
}

/**
 * POST /api/recruiter/jobs
 * Create a new job posting.
 */
async function createJob(req, res, next) {
    try {
        const { title, description, requirements, techstack, level, location, workType } = req.body;

        if (!title || !description) {
            return res.status(400).json({ success: false, message: 'Title and description are required' });
        }

        // Normalize techstack for smart matching
        const normalizedTechstack = await normalizeSkills(techstack || []);

        const job = await Job.create({
            recruiterId: req.user._id,
            title,
            description,
            requirements: requirements || [],
            techstack: techstack || [],
            normalizedTechstack,
            level: level || 'Mid',
            location: location || '',
            workType: workType || 'remote',
        });

        res.status(201).json({ success: true, data: { job } });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/recruiter/jobs
 * List jobs posted by the current recruiter.
 */
async function getRecruiterJobs(req, res, next) {
    try {
        const jobs = await Job.find({ recruiterId: req.user._id })
            .sort({ createdAt: -1 })
            .lean();

        res.json({ success: true, data: { jobs } });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/recruiter/candidates
 * Get candidate suggestions with trust scores.
 */
async function getCandidates(req, res, next) {
    try {
        const candidates = await User.find({ role: 'candidate', isApproved: true })
            .select('name email profileURL resumeData githubURL trustScore createdAt')
            .sort({ trustScore: -1 })
            .lean();

        res.json({ success: true, data: { candidates } });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/recruiter/candidates/:id/trust
 * Get detailed trust score breakdown for a candidate.
 */
async function getCandidateTrustScore(req, res, next) {
    try {
        const candidate = await User.findById(req.params.id)
            .select('name email resumeData githubURL trustScore')
            .lean();

        if (!candidate) {
            return res.status(404).json({ success: false, message: 'Candidate not found' });
        }

        let githubAnalysis = null;

        // If candidate has a GitHub URL, scrape and compare
        if (candidate.githubURL) {
            const githubUsername = candidate.githubURL.replace('https://github.com/', '').replace('/', '');
            const githubData = await scrapeGitHubProfile(githubUsername);

            if (githubData.exists && candidate.resumeData) {
                githubAnalysis = await compareResumeWithGitHub(candidate.resumeData, githubData);
            }
        }

        res.json({
            success: true,
            data: {
                candidate,
                githubAnalysis,
            },
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/recruiter/jobs/:jobId/matches
 * Match candidates to a specific job based on techstack overlap,
 * role similarity, and interview performance scores.
 */
async function getJobMatches(req, res, next) {
    try {
        const job = await Job.findOne({
            _id: req.params.jobId,
            recruiterId: req.user._id,
        }).lean();

        if (!job) {
            return res.status(404).json({ success: false, message: 'Job not found' });
        }

        // Use normalized techstack for smart matching (LLM-normalized slugs)
        const jobNormalized = job.normalizedTechstack || job.techstack.map((t) => t.toLowerCase());

        // Find completed interviews
        const matchFilter = { status: 'completed', finalized: true };

        const completedInterviews = await Interview.find(matchFilter)
            .select('userId role level techstack status')
            .lean();

        // We also need user normalizedSkills for matching
        const allUserIds = [...new Set(completedInterviews.map((iv) => iv.userId.toString()))];
        const usersWithSkills = await User.find({ _id: { $in: allUserIds } })
            .select('resumeData.normalizedSkills')
            .lean();
        const userNormMap = new Map();
        for (const u of usersWithSkills) {
            userNormMap.set(u._id.toString(), u.resumeData?.normalizedSkills || []);
        }

        if (completedInterviews.length === 0) {
            return res.json({ success: true, data: { job, matches: [] } });
        }

        // Group interviews by userId, keeping their best-matching interview
        const userInterviewMap = new Map();
        for (const iv of completedInterviews) {
            const uid = iv.userId.toString();
            // Use user's normalized resume skills + interview techstack for matching
            const userNormSkills = userNormMap.get(uid) || [];
            const ivTechLower = (iv.techstack || []).map((t) => t.toLowerCase());
            const combinedSkills = [...new Set([...userNormSkills, ...ivTechLower])];

            // Calculate overlap using normalized slugs
            const overlap = jobNormalized.length > 0
                ? combinedSkills.filter((t) => jobNormalized.includes(t)).length / jobNormalized.length
                : 0;

            // Level match bonus
            const levelMatch = iv.level === job.level ? 1 : 0.6;

            // Role similarity (simple keyword check)
            const roleMatch = iv.role?.toLowerCase().includes(job.title?.toLowerCase().split(' ')[0]?.toLowerCase() || '')
                ? 1 : 0.5;

            const relevanceScore = (overlap * 0.5) + (levelMatch * 0.25) + (roleMatch * 0.25);

            const existing = userInterviewMap.get(uid);
            if (!existing || existing.relevanceScore < relevanceScore) {
                userInterviewMap.set(uid, {
                    interviewId: iv._id,
                    techstack: iv.techstack,
                    role: iv.role,
                    level: iv.level,
                    techOverlap: overlap,
                    relevanceScore,
                });
            }
        }

        // Fetch feedback scores for all matched interviews
        const interviewIds = [...userInterviewMap.values()].map((v) => v.interviewId);
        const feedbacks = await Feedback.find({ interviewId: { $in: interviewIds } })
            .select('interviewId userId totalScore categoryScores')
            .lean();

        const feedbackByInterview = new Map();
        for (const fb of feedbacks) {
            feedbackByInterview.set(fb.interviewId.toString(), fb);
        }

        // Fetch user profiles
        const userIds = [...userInterviewMap.keys()];
        const users = await User.find({ _id: { $in: userIds } })
            .select('name email resumeData githubURL trustScore profileURL')
            .lean();

        const userMap = new Map();
        for (const u of users) {
            userMap.set(u._id.toString(), u);
        }

        // Build ranked match list
        const matches = [];
        for (const [uid, ivData] of userInterviewMap) {
            const user = userMap.get(uid);
            if (!user) continue;

            const feedback = feedbackByInterview.get(ivData.interviewId.toString());
            const interviewScore = feedback?.totalScore || 0;
            const trustScore = user.trustScore || 0;

            // Composite match score: relevance 40%, interview score 40%, trust 20%
            const matchScore = Math.round(
                (ivData.relevanceScore * 40) +
                ((interviewScore / 100) * 40) +
                ((trustScore / 100) * 20)
            );

            matches.push({
                candidate: user,
                interviewData: {
                    interviewId: ivData.interviewId,
                    role: ivData.role,
                    level: ivData.level,
                    techstack: ivData.techstack,
                    techOverlap: Math.round(ivData.techOverlap * 100),
                },
                feedback: feedback
                    ? {
                        totalScore: feedback.totalScore,
                        categoryScores: feedback.categoryScores,
                    }
                    : null,
                matchScore,
            });
        }

        // Sort by match score descending
        matches.sort((a, b) => b.matchScore - a.matchScore);

        res.json({ success: true, data: { job, matches } });
    } catch (error) {
        next(error);
    }
}

/**
 * POST /api/recruiter/send-email
 * Send a hire / shortlist email to a candidate.
 */
async function sendCandidateEmail(req, res, next) {
    try {
        const { candidateId, jobId, message } = req.body;

        if (!candidateId || !jobId) {
            return res.status(400).json({ success: false, message: 'candidateId and jobId are required' });
        }

        const [candidate, job, recruiterProfile] = await Promise.all([
            User.findById(candidateId).lean(),
            Job.findById(jobId).lean(),
            RecruiterProfile.findOne({ userId: req.user._id }).lean(),
        ]);

        if (!candidate) {
            return res.status(404).json({ success: false, message: 'Candidate not found' });
        }
        if (!job) {
            return res.status(404).json({ success: false, message: 'Job not found' });
        }

        const companyName = recruiterProfile?.companyName || 'Our Company';
        const recruiterName = req.user.name || 'Recruiter';

        const result = await sendHireEmail({
            to: candidate.email,
            candidateName: candidate.name,
            jobTitle: job.title,
            companyName,
            recruiterName,
            message: message || '',
        });

        res.json({
            success: true,
            message: `Email sent to ${candidate.email}`,
            data: { previewUrl: result.previewUrl },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    createRecruiterProfile,
    getRecruiterProfile,
    createJob,
    getRecruiterJobs,
    getCandidates,
    getCandidateTrustScore,
    getJobMatches,
    sendCandidateEmail,
};
