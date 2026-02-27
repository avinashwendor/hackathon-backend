const mongoose = require('mongoose');

const categoryScoreSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            enum: [
                'Communication Skills',
                'Technical Knowledge',
                'Problem Solving',
                'Cultural Fit',
                'Confidence and Clarity',
            ],
        },
        score: {
            type: Number,
            required: true,
            min: 0,
            max: 100,
        },
        comment: {
            type: String,
            required: true,
        },
    },
    { _id: false }
);

const feedbackSchema = new mongoose.Schema(
    {
        interviewId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Interview',
            required: [true, 'Interview ID is required'],
            index: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'User ID is required'],
            index: true,
        },
        totalScore: {
            type: Number,
            required: true,
            min: 0,
            max: 100,
        },
        categoryScores: {
            type: [categoryScoreSchema],
            validate: {
                validator: (v) => v.length === 5,
                message: 'Exactly 5 category scores are required',
            },
        },
        strengths: {
            type: [String],
            default: [],
        },
        areasForImprovement: {
            type: [String],
            default: [],
        },
        finalAssessment: {
            type: String,
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

feedbackSchema.index({ interviewId: 1, userId: 1 });

const Feedback = mongoose.model('Feedback', feedbackSchema);
module.exports = Feedback;
