const mongoose = require('mongoose');

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 5000;

/**
 * Connect to MongoDB with retry logic.
 * Fails fast with a clear error if the connection cannot be established.
 */
async function connectDB() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        throw new Error('MONGODB_URI environment variable is not set');
    }

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            await mongoose.connect(uri);
            console.log(`MongoDB connected successfully`);
            return;
        } catch (error) {
            console.error(`MongoDB connection attempt ${attempt}/${MAX_RETRIES} failed:`, error.message);
            if (attempt === MAX_RETRIES) {
                throw new Error(`Failed to connect to MongoDB after ${MAX_RETRIES} attempts`);
            }
            await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        }
    }
}

module.exports = { connectDB };
