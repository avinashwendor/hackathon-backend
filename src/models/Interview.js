const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'User ID is required'],
            index: true,
        },
        role: {
            type: String,
            required: [true, 'Interview role is required'],
            trim: true,
        },
        type: {
            type: String,
            enum: ['Behavioral', 'Technical', 'Mixed'],
            required: [true, 'Interview type is required'],
        },
        level: {
            type: String,
            enum: ['Junior', 'Mid', 'Senior'],
            default: 'Mid',
        },
        techstack: {
            type: [String],
            default: [],
        },
        questions: {
            type: [String],
            default: [],
        },
        transcript: [
            {
                role: {
                    type: String,
                    enum: ['user', 'assistant', 'system'],
                    required: true,
                },
                content: {
                    type: String,
                    required: true,
                },
            },
        ],
        status: {
            type: String,
            enum: ['pending', 'active', 'completed'],
            default: 'pending',
        },
        coverImage: {
            type: String,
            default: '',
        },
        finalized: {
            type: Boolean,
            default: false,
        },
        proctoring: {
            tabSwitchCount: { type: Number, default: 0 },
            gazeWarnings: { type: Number, default: 0 },
        },
    },
    {
        timestamps: true,
    }
);

interviewSchema.index({ userId: 1, createdAt: -1 });
interviewSchema.index({ finalized: 1, createdAt: -1 });

const Interview = mongoose.model('Interview', interviewSchema);
module.exports = Interview;
