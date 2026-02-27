const User = require('../models/User');
const RecruiterProfile = require('../models/RecruiterProfile');

/**
 * GET /api/admin/pending-recruiters
 * List recruiters awaiting admin approval.
 */
async function getPendingRecruiters(req, res, next) {
    try {
        const pendingProfiles = await RecruiterProfile.find({ adminApproved: false })
            .populate('userId', 'name email')
            .sort({ createdAt: -1 })
            .lean();

        res.json({ success: true, data: { recruiters: pendingProfiles } });
    } catch (error) {
        next(error);
    }
}

/**
 * PATCH /api/admin/recruiters/:id/approve
 * Approve or reject a recruiter.
 */
async function approveRecruiter(req, res, next) {
    try {
        const { approved, notes = '' } = req.body;
        const profileId = req.params.id;

        if (typeof approved !== 'boolean') {
            return res.status(400).json({ success: false, message: 'approved (boolean) is required' });
        }

        const profile = await RecruiterProfile.findById(profileId);
        if (!profile) {
            return res.status(404).json({ success: false, message: 'Recruiter profile not found' });
        }

        profile.adminApproved = approved;
        profile.approvalNotes = notes;
        await profile.save();

        // Update the user's approval status
        await User.findByIdAndUpdate(profile.userId, { isApproved: approved });

        res.json({
            success: true,
            message: approved ? 'Recruiter approved' : 'Recruiter rejected',
            data: { profile },
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { getPendingRecruiters, approveRecruiter };
