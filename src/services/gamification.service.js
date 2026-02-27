const User = require('../models/User');
const Interview = require('../models/Interview');
const Feedback = require('../models/Feedback');

/* ═══════════════════════════════════════════════════════════════
   Badge Definitions — milestone + streak + engagement
   ═══════════════════════════════════════════════════════════════ */

const BADGE_DEFINITIONS = [
    // ── Milestone badges ──
    {
        id: 'first_interview',
        name: 'First Steps',
        description: 'Completed your first interview',
        icon: 'eva:star-fill',
        color: '#f59e0b',
        check: (s) => s.completedCount >= 1,
    },
    {
        id: 'five_interviews',
        name: 'Interview Veteran',
        description: 'Completed 5 interviews',
        icon: 'eva:award-fill',
        color: '#8b5cf6',
        check: (s) => s.completedCount >= 5,
    },
    {
        id: 'ten_interviews',
        name: 'Interview Pro',
        description: 'Completed 10 interviews',
        icon: 'eva:shield-fill',
        color: '#6366f1',
        check: (s) => s.completedCount >= 10,
    },
    {
        id: 'high_scorer',
        name: 'High Achiever',
        description: 'Scored 80+ on an interview',
        icon: 'eva:trending-up-fill',
        color: '#10b981',
        check: (s) => s.highestScore >= 80,
    },
    {
        id: 'perfect_score',
        name: 'Perfectionist',
        description: 'Scored 95+ on an interview',
        icon: 'eva:flash-fill',
        color: '#ef4444',
        check: (s) => s.highestScore >= 95,
    },
    {
        id: 'resume_uploaded',
        name: 'Profile Complete',
        description: 'Uploaded and parsed your resume',
        icon: 'eva:file-text-fill',
        color: '#0ea5e9',
        check: (s) => s.hasResume,
    },
    {
        id: 'github_verified',
        name: 'Verified Developer',
        description: 'Verified your GitHub profile',
        icon: 'mdi:github',
        color: '#64748b',
        check: (s) => s.hasGitHub,
    },
    {
        id: 'consistency_king',
        name: 'Consistency King',
        description: 'Scored 60+ on 3 consecutive interviews',
        icon: 'eva:checkmark-circle-2-fill',
        color: '#14b8a6',
        check: (s) => s.consecutiveAbove60 >= 3,
    },
    {
        id: 'tech_wizard',
        name: 'Tech Wizard',
        description: 'Completed 3 technical interviews',
        icon: 'eva:code-fill',
        color: '#ec4899',
        check: (s) => s.technicalCount >= 3,
    },

    // ── Streak badges ──
    {
        id: 'streak_3',
        name: 'On Fire',
        description: '3-day login streak',
        icon: 'eva:activity-fill',
        color: '#f97316',
        check: (s) => s.longestStreak >= 3,
    },
    {
        id: 'streak_7',
        name: 'Weekly Warrior',
        description: '7-day login streak',
        icon: 'eva:fire-fill',
        color: '#ef4444',
        check: (s) => s.longestStreak >= 7,
    },
    {
        id: 'streak_30',
        name: 'Monthly Master',
        description: '30-day login streak',
        icon: 'eva:heart-fill',
        color: '#dc2626',
        check: (s) => s.longestStreak >= 30,
    },

    // ── Engagement badges ──
    {
        id: 'hired_interest',
        name: 'In Demand',
        description: 'A recruiter expressed interest in you',
        icon: 'eva:email-fill',
        color: '#6366f1',
        check: (s) => s.receivedHireEmail,
    },
    {
        id: 'improvement_plan',
        name: 'Self-Improver',
        description: 'Generated a personalized improvement plan',
        icon: 'eva:book-open-fill',
        color: '#0ea5e9',
        check: (s) => s.generatedPlan,
    },
];

/* ═══════════════════════════════════════════════════════════════
   Streak Tracking
   ═══════════════════════════════════════════════════════════════ */

/**
 * Update the user's daily streak. Rules:
 * - Same calendar day (UTC) → no-op
 * - Yesterday → increment current, maybe update longest
 * - Older → reset current to 1
 */
async function updateStreak(userId) {
    const user = await User.findById(userId).select('streak').lean();
    if (!user) return null;

    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const streak = user.streak || { current: 0, longest: 0, lastActiveDate: null };

    if (streak.lastActiveDate) {
        const lastDate = new Date(streak.lastActiveDate);
        const lastUTC = new Date(Date.UTC(lastDate.getUTCFullYear(), lastDate.getUTCMonth(), lastDate.getUTCDate()));
        const diffDays = Math.round((todayUTC - lastUTC) / (1000 * 60 * 60 * 24));

        if (diffDays === 0) {
            // Already active today — no change
            return streak;
        }

        if (diffDays === 1) {
            // Consecutive day
            streak.current += 1;
        } else {
            // Streak broken
            streak.current = 1;
        }
    } else {
        // First ever activity
        streak.current = 1;
    }

    streak.longest = Math.max(streak.longest, streak.current);
    streak.lastActiveDate = todayUTC;

    await User.findByIdAndUpdate(userId, { $set: { streak } });
    return streak;
}

/* ═══════════════════════════════════════════════════════════════
   Badge Evaluation
   ═══════════════════════════════════════════════════════════════ */

/**
 * Evaluate which badges a user has earned and persist any new ones.
 * Returns only the newly earned badges.
 */
async function evaluateBadges(userId) {
    const user = await User.findById(userId).lean();
    if (!user) return [];

    const interviews = await Interview.find({ userId, status: 'completed' }).lean();
    const feedbacks = await Feedback.find({ userId }).sort({ createdAt: 1 }).lean();

    const scores = feedbacks.map((f) => f.totalScore);
    let consecutiveAbove60 = 0;
    let maxConsecutive = 0;
    for (const score of scores) {
        if (score >= 60) {
            consecutiveAbove60 += 1;
            maxConsecutive = Math.max(maxConsecutive, consecutiveAbove60);
        } else {
            consecutiveAbove60 = 0;
        }
    }

    const stats = {
        completedCount: interviews.length,
        highestScore: scores.length > 0 ? Math.max(...scores) : 0,
        hasResume: Boolean(user.resumeData?.skills?.length > 0),
        hasGitHub: Boolean(user.githubURL),
        consecutiveAbove60: maxConsecutive,
        technicalCount: interviews.filter((iv) => iv.type === 'Technical').length,
        longestStreak: user.streak?.longest || 0,
        receivedHireEmail: Boolean(user.receivedHireEmail),
        generatedPlan: Boolean(user.generatedPlan),
    };

    const existingIds = new Set((user.badges || []).map((b) => b.id));
    const newBadges = [];

    for (const def of BADGE_DEFINITIONS) {
        if (!existingIds.has(def.id) && def.check(stats)) {
            newBadges.push({
                id: def.id,
                name: def.name,
                description: def.description,
                icon: def.icon,
                earnedAt: new Date(),
            });
        }
    }

    if (newBadges.length > 0) {
        await User.findByIdAndUpdate(userId, {
            $push: { badges: { $each: newBadges } },
        });
    }

    return newBadges;
}

/* ═══════════════════════════════════════════════════════════════
   Login Reward — single call from frontend on dashboard load
   ═══════════════════════════════════════════════════════════════ */

/**
 * Called once per session. Updates streak, evaluates badges, returns
 * everything the frontend needs for the daily pop-up.
 */
async function getLoginReward(userId) {
    const streak = await updateStreak(userId);
    const newBadges = await evaluateBadges(userId);

    // Fetch fresh user for all badges
    const user = await User.findById(userId).select('badges streak').lean();

    return {
        streak: user.streak,
        newBadges,
        allBadges: user.badges || [],
        allBadgeDefinitions: BADGE_DEFINITIONS.map((d) => ({
            id: d.id,
            name: d.name,
            description: d.description,
            icon: d.icon,
            color: d.color,
        })),
    };
}

module.exports = {
    updateStreak,
    evaluateBadges,
    getLoginReward,
    BADGE_DEFINITIONS,
};
