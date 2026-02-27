/**
 * Global error handler.
 * Catch-all for unhandled errors in route handlers.
 */
function errorHandler(err, req, res, _next) {
    console.error('Unhandled error:', err.message);

    // Mongoose validation errors
    if (err.name === 'ValidationError') {
        const messages = Object.values(err.errors).map((e) => e.message);
        return res.status(400).json({ success: false, message: 'Validation failed', errors: messages });
    }

    // Mongoose duplicate key error
    if (err.code === 11000) {
        const field = Object.keys(err.keyPattern)[0];
        return res.status(409).json({ success: false, message: `${field} already exists` });
    }

    // Multer file size error
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ success: false, message: 'File size exceeds 5MB limit' });
    }

    // Multer file type error
    if (err.message === 'Only PDF files are allowed') {
        return res.status(400).json({ success: false, message: err.message });
    }

    // JWT errors (fallback — most are caught in auth middleware)
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
        return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }

    // Default server error
    const statusCode = err.statusCode || 500;
    const message = process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message;

    res.status(statusCode).json({ success: false, message });
}

module.exports = { errorHandler };
