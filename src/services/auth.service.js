const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SALT_ROUNDS = 12;

/**
 * Hash a plaintext password using bcrypt.
 */
async function hashPassword(plainText) {
    return bcrypt.hash(plainText, SALT_ROUNDS);
}

/**
 * Compare a plaintext password against a bcrypt hash.
 */
async function comparePassword(plainText, hash) {
    return bcrypt.compare(plainText, hash);
}

/**
 * Generate a signed JWT for the given user.
 * Payload includes userId and role for downstream authorization.
 */
function generateToken(user) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET environment variable is not set');
    }

    return jwt.sign(
        { userId: user._id.toString(), role: user.role },
        secret,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
}

/**
 * Verify and decode a JWT. Returns the decoded payload or throws.
 */
function verifyToken(token) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET environment variable is not set');
    }

    return jwt.verify(token, secret);
}

module.exports = { hashPassword, comparePassword, generateToken, verifyToken };
