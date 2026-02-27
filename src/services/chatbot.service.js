const { getOpenAIClient } = require('../config/openai');
const User = require('../models/User');
const Interview = require('../models/Interview');
const Feedback = require('../models/Feedback');
const Job = require('../models/Job');
const { generateInterviewQuestions, normalizeSkills, getRandomCoverImage } = require('./openai.service');
const { sendHireEmail } = require('./email.service');

/* ═══════════════════════════════════════════════════════════════
   Tool Definitions — OpenAI function calling schemas
   ═══════════════════════════════════════════════════════════════ */

const SHARED_TOOLS = [
    {
        type: 'function',
        function: {
            name: 'get_my_profile',
            description: 'Get the current user profile including name, email, role, skills, resume summary, badges, and trust score.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
    {
        type: 'function',
        function: {
            name: 'get_platform_stats',
            description: 'Get platform-wide statistics: total interviews conducted, average scores, number of active jobs.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
];

const CANDIDATE_TOOLS = [
    {
        type: 'function',
        function: {
            name: 'get_my_interviews',
            description: 'Get all interviews for the current candidate — includes role, type, level, techstack, status, score, and date.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
    {
        type: 'function',
        function: {
            name: 'get_interview_feedback',
            description: 'Get detailed AI feedback for a specific interview by its ID — category scores, strengths, areas for improvement, and final assessment.',
            parameters: {
                type: 'object',
                properties: {
                    interview_id: { type: 'string', description: 'The MongoDB ObjectId of the interview' },
                },
                required: ['interview_id'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'get_my_score_trends',
            description: 'Get aggregated score trends across all completed interviews — average total score, category averages, best/worst categories, score over time.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
    {
        type: 'function',
        function: {
            name: 'get_resume_analysis',
            description: 'Get the candidate resume data — skills, experience, education, summary, top languages, years of experience.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
    {
        type: 'function',
        function: {
            name: 'search_jobs',
            description: 'Search active job postings. Can filter by keyword (matches title or techstack) and level.',
            parameters: {
                type: 'object',
                properties: {
                    keyword: { type: 'string', description: 'Search keyword to match against job title or techstack' },
                    level: { type: 'string', enum: ['Junior', 'Mid', 'Senior'], description: 'Experience level filter' },
                },
                required: [],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'start_interview',
            description: 'Start a new AI interview session for the candidate. Creates the interview with generated questions.',
            parameters: {
                type: 'object',
                properties: {
                    role: { type: 'string', description: 'Job role for the interview, e.g. "Full Stack Developer"' },
                    type: { type: 'string', enum: ['Behavioral', 'Technical', 'Mixed'], description: 'Interview type' },
                    level: { type: 'string', enum: ['Junior', 'Mid', 'Senior'], description: 'Experience level' },
                    techstack: { type: 'string', description: 'Comma-separated tech stack, e.g. "React, Node.js, MongoDB"' },
                },
                required: ['role', 'type', 'level', 'techstack'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'apply_to_job',
            description: 'Apply to a job posting by adding the candidate to the job applicants list.',
            parameters: {
                type: 'object',
                properties: {
                    job_id: { type: 'string', description: 'The MongoDB ObjectId of the job to apply to' },
                },
                required: ['job_id'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'generate_improvement_plan',
            description: 'Generate a personalized improvement plan based on all interview feedback, resume skills, and score trends. Returns a detailed markdown plan with specific action items.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
];

const RECRUITER_TOOLS = [
    {
        type: 'function',
        function: {
            name: 'get_my_jobs',
            description: 'Get all jobs posted by the recruiter — title, techstack, level, status, number of applicants.',
            parameters: { type: 'object', properties: {}, required: [] },
        },
    },
    {
        type: 'function',
        function: {
            name: 'get_job_applicants',
            description: 'Get all applicants for a specific job with their resume data, interview scores, and skill match info.',
            parameters: {
                type: 'object',
                properties: {
                    job_id: { type: 'string', description: 'The MongoDB ObjectId of the job' },
                },
                required: ['job_id'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'create_job',
            description: 'Post a new job listing on the platform.',
            parameters: {
                type: 'object',
                properties: {
                    title: { type: 'string', description: 'Job title, e.g. "Senior React Developer"' },
                    description: { type: 'string', description: 'Full job description' },
                    techstack: { type: 'string', description: 'Comma-separated required tech stack' },
                    level: { type: 'string', enum: ['Junior', 'Mid', 'Senior'], description: 'Experience level' },
                    location: { type: 'string', description: 'Job location or "Remote"' },
                    work_type: { type: 'string', enum: ['remote', 'onsite', 'hybrid'], description: 'Work arrangement' },
                },
                required: ['title', 'description', 'techstack', 'level'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'close_job',
            description: 'Close an active job posting so it no longer accepts applicants.',
            parameters: {
                type: 'object',
                properties: {
                    job_id: { type: 'string', description: 'The MongoDB ObjectId of the job to close' },
                },
                required: ['job_id'],
            },
        },
    },
    {
        type: 'function',
        function: {
            name: 'send_hire_email',
            description: 'Send a hire/interest email to a candidate for a specific job.',
            parameters: {
                type: 'object',
                properties: {
                    candidate_id: { type: 'string', description: 'The MongoDB ObjectId of the candidate' },
                    job_id: { type: 'string', description: 'The MongoDB ObjectId of the job' },
                    message: { type: 'string', description: 'Personal message to include in the email' },
                },
                required: ['candidate_id', 'job_id'],
            },
        },
    },
];

/* ═══════════════════════════════════════════════════════════════
   Tool Executors — each returns a JSON-serializable result
   ═══════════════════════════════════════════════════════════════ */

async function executeGetMyProfile(user) {
    return {
        name: user.name,
        email: user.email,
        role: user.role,
        skills: user.resumeData?.skills || [],
        normalizedSkills: user.resumeData?.normalizedSkills || [],
        summary: user.resumeData?.summary || 'No resume uploaded',
        yearsOfExperience: user.resumeData?.yearsOfExperience || 0,
        topLanguages: user.resumeData?.topLanguages || [],
        badges: user.badges || [],
        trustScore: user.trustScore,
    };
}

async function executeGetMyInterviews(userId) {
    const interviews = await Interview.find({ userId })
        .sort({ createdAt: -1 })
        .lean();

    const feedbacks = await Feedback.find({ userId }).lean();
    const feedbackMap = new Map(feedbacks.map((f) => [f.interviewId.toString(), f]));

    return interviews.map((i) => {
        const fb = feedbackMap.get(i._id.toString());
        return {
            id: i._id.toString(),
            role: i.role,
            type: i.type,
            level: i.level,
            techstack: i.techstack,
            status: i.status,
            score: fb?.totalScore ?? null,
            date: i.createdAt,
        };
    });
}

async function executeGetInterviewFeedback(interviewId) {
    const feedback = await Feedback.findOne({ interviewId }).lean();
    if (!feedback) return { error: 'No feedback found for this interview' };

    const interview = await Interview.findById(interviewId).lean();
    return {
        interviewRole: interview?.role || 'Unknown',
        totalScore: feedback.totalScore,
        categoryScores: feedback.categoryScores,
        strengths: feedback.strengths,
        areasForImprovement: feedback.areasForImprovement,
        finalAssessment: feedback.finalAssessment,
        date: feedback.createdAt,
    };
}

async function executeGetMyScoreTrends(userId) {
    const feedbacks = await Feedback.find({ userId }).sort({ createdAt: 1 }).lean();
    if (feedbacks.length === 0) return { message: 'No completed interviews yet' };

    const totalScores = feedbacks.map((f) => f.totalScore);
    const avgTotal = Math.round(totalScores.reduce((a, b) => a + b, 0) / totalScores.length);

    // Aggregate category averages
    const categoryMap = {};
    for (const fb of feedbacks) {
        for (const cat of fb.categoryScores) {
            if (!categoryMap[cat.name]) categoryMap[cat.name] = [];
            categoryMap[cat.name].push(cat.score);
        }
    }
    const categoryAverages = Object.entries(categoryMap).map(([name, scores]) => ({
        name,
        average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
        best: Math.max(...scores),
        worst: Math.min(...scores),
    }));

    const sorted = [...categoryAverages].sort((a, b) => b.average - a.average);

    return {
        totalInterviews: feedbacks.length,
        averageTotalScore: avgTotal,
        bestScore: Math.max(...totalScores),
        worstScore: Math.min(...totalScores),
        latestScore: totalScores[totalScores.length - 1],
        categoryAverages,
        bestCategory: sorted[0]?.name || '-',
        weakestCategory: sorted[sorted.length - 1]?.name || '-',
        scoreTimeline: feedbacks.map((f) => ({ date: f.createdAt, score: f.totalScore })),
    };
}

async function executeGetResumeAnalysis(user) {
    if (!user.resumeData?.skills?.length) {
        return { message: 'No resume data found. Upload a resume first.' };
    }
    return {
        skills: user.resumeData.skills,
        normalizedSkills: user.resumeData.normalizedSkills,
        experience: user.resumeData.experience,
        education: user.resumeData.education,
        summary: user.resumeData.summary,
        topLanguages: user.resumeData.topLanguages,
        yearsOfExperience: user.resumeData.yearsOfExperience,
    };
}

async function executeSearchJobs({ keyword, level }) {
    const query = { status: 'active' };
    if (level) query.level = level;
    if (keyword) {
        const regex = new RegExp(keyword, 'i');
        query.$or = [
            { title: regex },
            { techstack: regex },
            { description: regex },
        ];
    }

    const jobs = await Job.find(query)
        .sort({ createdAt: -1 })
        .limit(10)
        .lean();

    return jobs.map((j) => ({
        id: j._id.toString(),
        title: j.title,
        description: j.description.substring(0, 200) + (j.description.length > 200 ? '...' : ''),
        techstack: j.techstack,
        level: j.level,
        location: j.location || 'Not specified',
        workType: j.workType,
        applicants: j.applicants?.length || 0,
        postedAt: j.createdAt,
    }));
}

async function executeStartInterview(userId, user, { role, type, level, techstack }) {
    const techstackArr = techstack.split(',').map((s) => s.trim()).filter(Boolean);

    // Build resume context for personalized questions
    const resumeContext = user.resumeData?.skills?.length
        ? {
            summary: user.resumeData.summary,
            skills: user.resumeData.skills,
            yearsOfExperience: user.resumeData.yearsOfExperience,
            experience: user.resumeData.experience,
        }
        : null;

    const questions = await generateInterviewQuestions({
        role, level, techstack: techstackArr.join(', '), type, amount: 5, resumeContext,
    });

    const interview = await Interview.create({
        userId,
        role,
        type,
        level,
        techstack: techstackArr,
        questions,
        coverImage: getRandomCoverImage(),
        status: 'pending',
    });

    return {
        id: interview._id.toString(),
        message: `Interview created for "${role}" (${type}, ${level}).`,
        questionsGenerated: questions.length,
        interviewUrl: `/interview/${interview._id}`,
    };
}

async function executeApplyToJob(userId, { job_id }) {
    const job = await Job.findById(job_id);
    if (!job) return { error: 'Job not found' };
    if (job.status !== 'active') return { error: 'This job is no longer accepting applications' };
    if (job.applicants.includes(userId)) return { error: 'You have already applied to this job' };

    job.applicants.push(userId);
    await job.save();

    return { message: `Successfully applied to "${job.title}"`, jobTitle: job.title };
}

async function executeGenerateImprovementPlan(userId, user) {
    const feedbacks = await Feedback.find({ userId }).sort({ createdAt: -1 }).lean();
    const openai = getOpenAIClient();

    const dataContext = {
        name: user.name,
        skills: user.resumeData?.skills || [],
        yearsOfExperience: user.resumeData?.yearsOfExperience || 0,
        totalInterviews: feedbacks.length,
        feedbacks: feedbacks.slice(0, 5).map((f) => ({
            totalScore: f.totalScore,
            categoryScores: f.categoryScores,
            strengths: f.strengths,
            areasForImprovement: f.areasForImprovement,
        })),
    };

    const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
            {
                role: 'system',
                content: 'You are a career coach. Generate a detailed, actionable improvement plan in markdown format. Use tables for skill gaps, numbered lists for action items, and be specific.',
            },
            {
                role: 'user',
                content: `Create a personalized improvement plan for this candidate:\n${JSON.stringify(dataContext, null, 2)}`,
            },
        ],
        temperature: 0.7,
        max_tokens: 2000,
    });

    return { plan: response.choices[0].message.content };
}

async function executeGetMyJobs(recruiterId) {
    const jobs = await Job.find({ recruiterId }).sort({ createdAt: -1 }).lean();
    return jobs.map((j) => ({
        id: j._id.toString(),
        title: j.title,
        techstack: j.techstack,
        level: j.level,
        status: j.status,
        applicantCount: j.applicants?.length || 0,
        location: j.location || 'Not specified',
        workType: j.workType,
        postedAt: j.createdAt,
    }));
}

async function executeGetJobApplicants(recruiterId, { job_id }) {
    const job = await Job.findOne({ _id: job_id, recruiterId }).populate('applicants', '-passwordHash').lean();
    if (!job) return { error: 'Job not found or not owned by you' };

    const applicantData = [];
    for (const applicant of job.applicants || []) {
        const feedbacks = await Feedback.find({ userId: applicant._id }).sort({ createdAt: -1 }).limit(3).lean();
        const avgScore = feedbacks.length > 0
            ? Math.round(feedbacks.reduce((sum, f) => sum + f.totalScore, 0) / feedbacks.length)
            : null;

        // Calculate skill match
        const candidateSkills = applicant.resumeData?.normalizedSkills || [];
        const jobTechNormalized = job.normalizedTechstack || [];
        const matchingSkills = candidateSkills.filter((s) => jobTechNormalized.includes(s));

        applicantData.push({
            id: applicant._id.toString(),
            name: applicant.name,
            email: applicant.email,
            skills: applicant.resumeData?.skills || [],
            yearsOfExperience: applicant.resumeData?.yearsOfExperience || 0,
            averageInterviewScore: avgScore,
            interviewCount: feedbacks.length,
            skillMatch: {
                matching: matchingSkills,
                matchPercent: jobTechNormalized.length > 0
                    ? Math.round((matchingSkills.length / jobTechNormalized.length) * 100)
                    : 0,
            },
            trustScore: applicant.trustScore,
        });
    }

    return {
        jobTitle: job.title,
        totalApplicants: applicantData.length,
        applicants: applicantData.sort((a, b) => (b.averageInterviewScore || 0) - (a.averageInterviewScore || 0)),
    };
}

async function executeCreateJob(recruiterId, { title, description, techstack, level, location, work_type }) {
    const techstackArr = techstack.split(',').map((s) => s.trim()).filter(Boolean);
    const normalizedTechstack = await normalizeSkills(techstackArr);

    const job = await Job.create({
        recruiterId,
        title,
        description,
        techstack: techstackArr,
        normalizedTechstack,
        level,
        location: location || '',
        workType: work_type || 'remote',
    });

    return { id: job._id.toString(), message: `Job "${title}" posted successfully`, jobId: job._id.toString() };
}

async function executeCloseJob(recruiterId, { job_id }) {
    const job = await Job.findOne({ _id: job_id, recruiterId });
    if (!job) return { error: 'Job not found or not owned by you' };
    if (job.status === 'closed') return { error: 'Job is already closed' };

    job.status = 'closed';
    await job.save();
    return { message: `Job "${job.title}" has been closed` };
}

async function executeSendHireEmail(recruiterId, { candidate_id, job_id, message }) {
    const recruiterUser = await User.findById(recruiterId).lean();
    const candidate = await User.findById(candidate_id).lean();
    const job = await Job.findOne({ _id: job_id, recruiterId }).lean();

    if (!candidate) return { error: 'Candidate not found' };
    if (!job) return { error: 'Job not found or not owned by you' };

    await sendHireEmail({
        candidateEmail: candidate.email,
        candidateName: candidate.name,
        recruiterName: recruiterUser.name,
        jobTitle: job.title,
        personalMessage: message || '',
    });

    return { message: `Hire email sent to ${candidate.name} (${candidate.email}) for "${job.title}"` };
}

async function executeGetPlatformStats() {
    const [totalInterviews, totalFeedbacks, activeJobs, totalUsers] = await Promise.all([
        Interview.countDocuments(),
        Feedback.countDocuments(),
        Job.countDocuments({ status: 'active' }),
        User.countDocuments({ role: 'candidate' }),
    ]);

    const avgScoreResult = await Feedback.aggregate([
        { $group: { _id: null, avgScore: { $avg: '$totalScore' } } },
    ]);

    return {
        totalInterviews,
        completedWithFeedback: totalFeedbacks,
        activeJobs,
        totalCandidates: totalUsers,
        averageScore: avgScoreResult[0]?.avgScore ? Math.round(avgScoreResult[0].avgScore) : 0,
    };
}

/* ═══════════════════════════════════════════════════════════════
   Tool Router — dispatches tool calls to executors
   ═══════════════════════════════════════════════════════════════ */

async function executeTool(toolName, args, user) {
    const userId = user._id;

    switch (toolName) {
        case 'get_my_profile':
            return executeGetMyProfile(user);
        case 'get_my_interviews':
            return executeGetMyInterviews(userId);
        case 'get_interview_feedback':
            return executeGetInterviewFeedback(args.interview_id);
        case 'get_my_score_trends':
            return executeGetMyScoreTrends(userId);
        case 'get_resume_analysis':
            return executeGetResumeAnalysis(user);
        case 'search_jobs':
            return executeSearchJobs(args);
        case 'start_interview':
            return executeStartInterview(userId, user, args);
        case 'apply_to_job':
            return executeApplyToJob(userId, args);
        case 'generate_improvement_plan':
            return executeGenerateImprovementPlan(userId, user);
        case 'get_my_jobs':
            return executeGetMyJobs(userId);
        case 'get_job_applicants':
            return executeGetJobApplicants(userId, args);
        case 'create_job':
            return executeCreateJob(userId, args);
        case 'close_job':
            return executeCloseJob(userId, args);
        case 'send_hire_email':
            return executeSendHireEmail(userId, args);
        case 'get_platform_stats':
            return executeGetPlatformStats();
        default:
            return { error: `Unknown tool: ${toolName}` };
    }
}

/* ═══════════════════════════════════════════════════════════════
   System Prompts — role-specific context
   ═══════════════════════════════════════════════════════════════ */

function buildSystemPrompt(user) {
    const base = `You are HireAI Assistant — an intelligent, friendly career assistant on the HireAI platform. You have access to tools that let you read user data and take actions on their behalf.

Current user: ${user.name} (${user.email})
Role: ${user.role}
Current date: ${new Date().toISOString().split('T')[0]}

CRITICAL — VISUAL RESPONSE FORMAT:
You MUST render data visually using special blocks. Our frontend renders these as interactive charts and widgets.
ALWAYS prefer visual blocks over plain text/tables when presenting numerical data, comparisons, or trends.

Available visual blocks (embed inline in your response):

1. CHART BLOCK — for any numerical data visualization:
:::chart {"type":"bar","title":"Category Scores","categories":["Communication","Technical","Problem Solving"],"series":[{"name":"Score","data":[85,72,90]}]} :::

Supported chart types: "bar", "line", "area", "radar", "pie", "donut"
- Use "bar" for comparisons (scores across categories, applicant counts)
- Use "radar" for multi-dimensional profiles (skill coverage, category scores)
- Use "line" or "area" for trends over time (score timeline)
- Use "pie" or "donut" for proportions/distributions (skill breakdown)
- For pie/donut: use "labels" array and flat "series" array: :::chart {"type":"donut","title":"Skills","labels":["React","Node","Python"],"series":[40,35,25]} :::

2. STATS BLOCK — for key metrics summary:
:::stats [{"label":"Total Interviews","value":"12","icon":"eva:mic-fill","color":"primary"},{"label":"Avg Score","value":"78%","icon":"eva:trending-up-fill","color":"success"},{"label":"Best Category","value":"Technical","icon":"eva:star-fill","color":"warning"},{"label":"Jobs Applied","value":"5","icon":"eva:briefcase-fill","color":"info"}] :::

Colors: "primary" (indigo), "success" (green), "warning" (amber), "error" (red), "info" (blue), "secondary" (purple)
Icons: use "eva:" prefix icons (eva:mic-fill, eva:star-fill, eva:trending-up-fill, eva:briefcase-fill, eva:people-fill, eva:checkmark-circle-fill, etc.)

3. PROGRESS BLOCK — for skill levels, completion, percentages:
:::progress [{"label":"Communication","value":85,"color":"success"},{"label":"Technical Knowledge","value":72,"color":"primary"},{"label":"Problem Solving","value":90,"color":"info"},{"label":"Confidence","value":65,"color":"warning"}] :::

RULES FOR VISUAL RESPONSES:
- ALWAYS use :::stats for overview/summary data (number of interviews, avg scores, etc.)
- ALWAYS use :::chart for score comparisons, trends, category breakdowns
- ALWAYS use :::progress for skill levels or percentage-based data
- Combine visuals with brief markdown text explanations
- Use multiple visual blocks in one response when showing different aspects of data
- The JSON must be valid and on a single line inside the ::: delimiters
- You can mix markdown text between visual blocks
- DO NOT put visual blocks inside markdown code blocks
- Keep chart data concise — max 8-10 data points per chart

Response guidelines:
- Be concise but thorough
- When giving advice, use numbered action items
- If the user asks to do something and the tool succeeds, confirm what you did
- If a tool returns an error, explain it clearly and suggest alternatives
- Never make up data — always use tools to fetch real information`;

    if (user.role === 'candidate') {
        return `${base}

You help candidates prepare for interviews, analyze their performance, find jobs, and improve their skills. You can:
- Show their interview history and detailed feedback
- Analyze score trends and identify weak areas
- Review their resume and suggest improvements
- Search for matching jobs and apply on their behalf
- Start new interview sessions
- Generate personalized improvement plans

Always be encouraging but honest. Back up advice with the user's actual data.`;
    }

    return `${base}

You help recruiters manage job postings, review applicants, and find the best candidates. You can:
- Show all posted jobs and their applicant counts
- Get detailed applicant info with skill match scores
- Post new job listings
- Close job postings
- Send hire emails to candidates

Focus on helping recruiters make data-driven hiring decisions.`;
}

/* ═══════════════════════════════════════════════════════════════
   Main Chat Handler — multi-turn tool calling loop
   ═══════════════════════════════════════════════════════════════ */

/**
 * Process a chat request with multi-turn tool calling.
 * Loops until the model returns a final text response (no more tool calls).
 *
 * @param {Object} user - Authenticated user document
 * @param {Array} messages - Conversation history from the client
 * @returns {Object} { role: 'assistant', content: string }
 */
async function processChat(user, messages) {
    const openai = getOpenAIClient();

    // Select tools based on user role
    const tools = [
        ...SHARED_TOOLS,
        ...(user.role === 'candidate' ? CANDIDATE_TOOLS : RECRUITER_TOOLS),
    ];

    // Prepend system prompt
    const fullMessages = [
        { role: 'system', content: buildSystemPrompt(user) },
        ...messages,
    ];

    // Multi-turn tool calling loop (max 8 iterations to prevent runaway)
    const MAX_TOOL_ROUNDS = 8;
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const response = await openai.chat.completions.create({
            model: 'gpt-4o',
            messages: fullMessages,
            tools,
            tool_choice: 'auto',
            temperature: 0.6,
            max_tokens: 4000,
        });

        const assistantMessage = response.choices[0].message;
        fullMessages.push(assistantMessage);

        // If no tool calls, we have the final response
        if (!assistantMessage.tool_calls || assistantMessage.tool_calls.length === 0) {
            return { role: 'assistant', content: assistantMessage.content };
        }

        // Execute all tool calls in parallel
        const toolResults = await Promise.all(
            assistantMessage.tool_calls.map(async (toolCall) => {
                const args = JSON.parse(toolCall.function.arguments || '{}');
                let result;
                try {
                    result = await executeTool(toolCall.function.name, args, user);
                } catch (err) {
                    result = { error: `Tool execution failed: ${err.message}` };
                }
                return {
                    role: 'tool',
                    tool_call_id: toolCall.id,
                    content: JSON.stringify(result),
                };
            })
        );

        // Feed tool results back into the conversation
        fullMessages.push(...toolResults);
    }

    // Fallback — shouldn't normally reach here
    return { role: 'assistant', content: 'I processed your request but ran into complexity limits. Could you try a simpler question?' };
}

module.exports = { processChat };
