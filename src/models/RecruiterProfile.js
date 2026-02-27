const mongoose = require('mongoose');

const recruiterProfileSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'User ID is required'],
            unique: true,
        },
        companyName: {
            type: String,
            required: [true, 'Company name is required'],
            trim: true,
        },
        companyDomain: {
            type: String,
            required: [true, 'Company domain is required'],
            trim: true,
            lowercase: true,
        },
        companyVerified: {
            type: Boolean,
            default: false,
        },
        domainTrustScore: {
            type: Number,
            default: 0,
            min: 0,
            max: 100,
        },
        adminApproved: {
            type: Boolean,
            default: false,
        },
        approvalNotes: {
            type: String,
            default: '',
        },
        verificationDetails: {
            hasValidWebsite: { type: Boolean, default: false },
            hasContactInfo: { type: Boolean, default: false },
            hasSocialPresence: { type: Boolean, default: false },
            pageTitle: { type: String, default: '' },
            checkedAt: { type: Date },
        },
    },
    {
        timestamps: true,
    }
);

const RecruiterProfile = mongoose.model('RecruiterProfile', recruiterProfileSchema);
module.exports = RecruiterProfile;
