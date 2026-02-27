const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
    {
        recruiterId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'Recruiter ID is required'],
            index: true,
        },
        title: {
            type: String,
            required: [true, 'Job title is required'],
            trim: true,
        },
        description: {
            type: String,
            required: [true, 'Job description is required'],
        },
        requirements: {
            type: [String],
            default: [],
        },
        techstack: {
            type: [String],
            default: [],
        },
        normalizedTechstack: {
            type: [String],
            default: [],
        },
        level: {
            type: String,
            enum: ['Junior', 'Mid', 'Senior'],
            default: 'Mid',
        },
        location: {
            type: String,
            default: '',
        },
        workType: {
            type: String,
            enum: ['remote', 'onsite', 'hybrid'],
            default: 'remote',
        },
        status: {
            type: String,
            enum: ['active', 'closed'],
            default: 'active',
        },
        applicants: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User',
            },
        ],
    },
    {
        timestamps: true,
    }
);

jobSchema.index({ recruiterId: 1, status: 1 });
jobSchema.index({ status: 1, createdAt: -1 });

const Job = mongoose.model('Job', jobSchema);
module.exports = Job;
