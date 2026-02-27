require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { connectDB } = require('./config/db');
const { errorHandler } = require('./middleware/errorHandler.middleware');

// Route imports
const authRoutes = require('./routes/auth.routes');
const interviewRoutes = require('./routes/interview.routes');
const feedbackRoutes = require('./routes/feedback.routes');
const recruiterRoutes = require('./routes/recruiter.routes');
const adminRoutes = require('./routes/admin.routes');
const resumeRoutes = require('./routes/resume.routes');
const chatRoutes = require('./routes/chat.routes');
const gamificationRoutes = require('./routes/gamification.routes');

const app = express();
const PORT = process.env.PORT || 5000;

// --------------- Middleware ---------------
const allowedOrigins = [
    'http://localhost:5173',
    'https://frontend-psi-six-18.vercel.app',
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (like mobile apps or curl requests)
        // Allow mapped origins, or dynamically allow ANY vercel preview/prod domain
        if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-requested-with'],
}));
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// --------------- Health Check ---------------
app.get('/api/health', (_req, res) => {
    res.json({ success: true, message: 'Interview Platform API is running', timestamp: new Date().toISOString() });
});

// --------------- Routes ---------------
app.use('/api/auth', authRoutes);
app.use('/api/interviews', interviewRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/recruiter', recruiterRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/gamification', gamificationRoutes);

// --------------- 404 Handler ---------------
app.use((_req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
});

// --------------- Error Handler ---------------
app.use(errorHandler);

// --------------- Start Server ---------------
async function startServer() {
    try {
        await connectDB();
        // In Vercel serverless functions, we export the app and don't call listen()
        if (process.env.NODE_ENV !== 'production') {
            app.listen(PORT, () => {
                console.log(`Server running on port ${PORT}`);
                console.log(`Health check: http://localhost:${PORT}/api/health`);
            });
        }
    } catch (error) {
        console.error('Failed to start server:', error.message);
        if (process.env.NODE_ENV !== 'production') {
            process.exit(1);
        }
    }
}

startServer();

// Export the Express API for Serverless Environments
module.exports = app;
