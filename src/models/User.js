const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Name is required'],
            trim: true,
            minlength: [2, 'Name must be at least 2 characters'],
            maxlength: [100, 'Name must be at most 100 characters'],
        },
        email: {
            type: String,
            required: [true, 'Email is required'],
            unique: true,
            lowercase: true,
            trim: true,
        },
        passwordHash: {
            type: String,
            required: [true, 'Password is required'],
        },
        role: {
            type: String,
            enum: ['candidate', 'recruiter', 'admin'],
            default: 'candidate',
        },
        profileURL: {
            type: String,
            default: '',
        },
        resumeURL: {
            type: String,
            default: '',
        },
        resumeData: {
            skills: [String],
            normalizedSkills: [String],
            experience: [String],
            education: [String],
            summary: String,
            topLanguages: [String],
            yearsOfExperience: Number,
            parsedName: String,
            parsedEmail: String,
        },
        githubURL: {
            type: String,
            default: '',
        },
        linkedinURL: {
            type: String,
            default: '',
        },
        badges: [
            {
                id: { type: String, required: true },
                name: { type: String, required: true },
                description: String,
                icon: String,
                earnedAt: { type: Date, default: Date.now },
            },
        ],
        trustScore: {
            type: Number,
            default: 0,
            min: 0,
            max: 100,
        },
        streak: {
            current: { type: Number, default: 0 },
            longest: { type: Number, default: 0 },
            lastActiveDate: { type: Date, default: null },
        },
        isApproved: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
    }
);

// unique:true on email field already creates the index
userSchema.index({ role: 1 });

/**
 * Exclude passwordHash from JSON responses by default.
 */
userSchema.methods.toJSON = function () {
    const user = this.toObject();
    delete user.passwordHash;
    return user;
};

const User = mongoose.model('User', userSchema);
module.exports = User;
