const { getOpenAIClient } = require('../config/openai');

const COVER_IMAGES = [
    '/covers/adobe.png',
    '/covers/amazon.png',
    '/covers/facebook.png',
    '/covers/hostinger.png',
    '/covers/pinterest.png',
    '/covers/quora.png',
    '/covers/reddit.png',
    '/covers/skype.png',
    '/covers/spotify.png',
    '/covers/telegram.png',
    '/covers/tiktok.png',
    '/covers/yahoo.png',
];

function getRandomCoverImage() {
    return COVER_IMAGES[Math.floor(Math.random() * COVER_IMAGES.length)];
}

/**
 * Generate interview questions using GPT-4o.
 * Mirrors the reference's /api/vapi/generate route logic.
 */
async function generateInterviewQuestions({ role, level, techstack, type, amount = 5, resumeContext }) {
    const openai = getOpenAIClient();

    // Build a resume context block for personalized questions
    let resumeBlock = '';
    if (resumeContext) {
        const parts = [];
        if (resumeContext.summary) parts.push(`Candidate Summary: ${resumeContext.summary}`);
        if (resumeContext.yearsOfExperience) parts.push(`Years of Experience: ${resumeContext.yearsOfExperience}`);
        if (resumeContext.skills?.length > 0) parts.push(`Resume Skills: ${resumeContext.skills.join(', ')}`);
        if (resumeContext.experience?.length > 0) parts.push(`Experience: ${resumeContext.experience.join(' | ')}`);
        if (parts.length > 0) {
            resumeBlock = `\n\nCandidate Background (use this to make questions more relevant and personalized):\n${parts.join('\n')}`;
        }
    }

    const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
            {
                role: 'system',
                content: 'You are an expert technical interviewer. Generate interview questions based on the provided parameters. When candidate background is provided, tailor questions to their specific experience and skill level.',
            },
            {
                role: 'user',
                content: `Prepare questions for a job interview.
The job role is ${role}.
The job experience level is ${level}.
The tech stack used in the job is: ${techstack}.
The focus between behavioural and technical questions should lean towards: ${type}.
The amount of questions required is: ${amount}.${resumeBlock}
Please return only the questions, without any additional text.
The questions are going to be read by a voice assistant so do not use "/" or "*" or any other special characters which might break the voice assistant.
Return the questions formatted like this:
["Question 1", "Question 2", "Question 3"]`,
            },
        ],
        temperature: 0.7,
        max_tokens: 5000,
    });

    const content = response.choices[0].message.content.trim();

    // Parse the JSON array from the response
    try {
        return JSON.parse(content);
    } catch {
        // Fallback: split by newlines if JSON parsing fails
        return content
            .split('\n')
            .map((q) => q.replace(/^\d+\.\s*/, '').trim())
            .filter(Boolean);
    }
}

/**
 * Generate structured feedback from an interview transcript.
 * Mirrors the reference's createFeedback action.
 */
async function generateFeedback(transcript) {
    const openai = getOpenAIClient();

    const formattedTranscript = transcript
        .map((sentence) => `- ${sentence.role}: ${sentence.content}`)
        .join('\n');

    const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
            {
                role: 'system',
                content:
                    'You are a professional interviewer analyzing a mock interview. Your task is to evaluate the candidate based on structured categories. Return valid JSON only, no markdown.',
            },
            {
                role: 'user',
                content: `Analyze this mock interview transcript and provide structured feedback.

Transcript:
${formattedTranscript}

Score the candidate from 0 to 100 in these exact categories:
- Communication Skills: Clarity, articulation, structured responses.
- Technical Knowledge: Understanding of key concepts for the role.
- Problem Solving: Ability to analyze problems and propose solutions.
- Cultural Fit: Alignment with company values and job role.
- Confidence and Clarity: Confidence in responses, engagement, and clarity.

Be thorough and honest. Don't be lenient — if there are mistakes, point them out.

Return ONLY valid JSON in this exact format:
{
  "totalScore": <number>,
  "categoryScores": [
    { "name": "Communication Skills", "score": <number>, "comment": "<string>" },
    { "name": "Technical Knowledge", "score": <number>, "comment": "<string>" },
    { "name": "Problem Solving", "score": <number>, "comment": "<string>" },
    { "name": "Cultural Fit", "score": <number>, "comment": "<string>" },
    { "name": "Confidence and Clarity", "score": <number>, "comment": "<string>" }
  ],
  "strengths": ["<string>", ...],
  "areasForImprovement": ["<string>", ...],
  "finalAssessment": "<string>"
}`,
            },
        ],
        temperature: 0.5,
        max_tokens: 3000,
        response_format: { type: 'json_object' },
    });

    const content = response.choices[0].message.content.trim();
    return JSON.parse(content);
}

/**
 * Parse a resume from raw text content using GPT-4o.
 */
async function parseResume(resumeText) {
    const openai = getOpenAIClient();

    const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
            {
                role: 'system',
                content: 'You are a resume parser. Extract structured data from resumes. Return valid JSON only.',
            },
            {
                role: 'user',
                content: `Parse this resume and extract structured data.

Resume:
${resumeText}

Return ONLY valid JSON in this format:
{
  "name": "<string>",
  "email": "<string>",
  "skills": ["<string>", ...],
  "experience": [
    { "title": "<string>", "company": "<string>", "duration": "<string>", "description": "<string>" }
  ],
  "education": [
    { "degree": "<string>", "institution": "<string>", "year": "<string>" }
  ],
  "summary": "<string>",
  "topLanguages": ["<string>", ...],
  "yearsOfExperience": <number>
}`,
            },
        ],
        temperature: 0.3,
        max_tokens: 2000,
        response_format: { type: 'json_object' },
    });

    return JSON.parse(response.choices[0].message.content.trim());
}

/**
 * Compare resume data against GitHub profile data.
 * Returns a consistency analysis with flags.
 */
async function compareResumeWithGitHub(resumeData, githubData) {
    const openai = getOpenAIClient();

    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content:
                    'You are an AI fraud detection analyst. Compare resume claims against GitHub data to find inconsistencies. Return valid JSON only.',
            },
            {
                role: 'user',
                content: `Compare this candidate's resume against their GitHub profile data and find inconsistencies.

Resume Data:
${JSON.stringify(resumeData, null, 2)}

GitHub Data:
${JSON.stringify(githubData, null, 2)}

Return ONLY valid JSON:
{
  "consistencyScore": <0-100>,
  "flags": ["<string describing each inconsistency>"],
  "matches": ["<string describing each match>"],
  "overallAssessment": "<string>",
  "isConsistent": <boolean>
}`,
            },
        ],
        temperature: 0.3,
        max_tokens: 1500,
        response_format: { type: 'json_object' },
    });

    return JSON.parse(response.choices[0].message.content.trim());
}

/**
 * Normalize an array of skill strings to canonical lowercase slugs.
 * Uses GPT-4o-mini for cost-effectiveness (~$0.15/M tokens).
 * E.g. "React JS" → "react", "Node.js" → "nodejs", "PostgreSQL" → "postgresql"
 * Called once at write-time (resume upload / job post), never at match time.
 */
async function normalizeSkills(skills) {
    if (!skills || skills.length === 0) return [];

    const openai = getOpenAIClient();

    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            {
                role: 'system',
                content:
                    'You normalize technology skill names to canonical lowercase slugs. Remove dots, spaces, and version numbers. Map aliases to the same slug. Return valid JSON only.',
            },
            {
                role: 'user',
                content: `Map each skill to its canonical lowercase slug (no spaces, no dots, no version numbers). Aliases must map to the same slug.

Examples:
- "React JS" → "react"
- "ReactJS" → "react"  
- "React.js" → "react"
- "Node.js" → "nodejs"
- "node" → "nodejs"
- "PostgreSQL" → "postgresql"
- "Postgres" → "postgresql"
- "TypeScript" → "typescript"
- "TS" → "typescript"
- "Vue.js" → "vue"
- "MongoDB" → "mongodb"
- "Mongo" → "mongodb"
- "Amazon Web Services" → "aws"
- "AWS" → "aws"
- "C++" → "cpp"
- "C#" → "csharp"
- "Next.js" → "nextjs"

Skills to normalize:
${JSON.stringify(skills)}

Return ONLY valid JSON: { "normalized": ["slug1", "slug2", ...] }`,
            },
        ],
        temperature: 0,
        max_tokens: 500,
        response_format: { type: 'json_object' },
    });

    const result = JSON.parse(response.choices[0].message.content.trim());
    return result.normalized || [];
}

module.exports = {
    generateInterviewQuestions,
    generateFeedback,
    parseResume,
    compareResumeWithGitHub,
    normalizeSkills,
    getRandomCoverImage,
};
