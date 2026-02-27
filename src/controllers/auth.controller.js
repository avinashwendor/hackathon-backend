const User = require('../models/User');
const { hashPassword, comparePassword, generateToken } = require('../services/auth.service');

/**
 * POST /api/auth/signup
 * Register a new candidate or recruiter.
 */
async function signup(req, res, next) {
    try {
        const { name, email, password, role = 'candidate' } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
        }

        if (!['candidate', 'recruiter'].includes(role)) {
            return res.status(400).json({ success: false, message: 'Role must be candidate or recruiter' });
        }

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(409).json({ success: false, message: 'Email already registered' });
        }

        const passwordHash = await hashPassword(password);
        const user = await User.create({ name, email, passwordHash, role });

        const token = generateToken(user);

        res.status(201).json({
            success: true,
            message: 'Account created successfully',
            data: { user: user.toJSON(), token },
        });
    } catch (error) {
        next(error);
    }
}

/**
 * POST /api/auth/signin
 * Authenticate and return a JWT.
 */
async function signin(req, res, next) {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ success: false, message: 'Email and password are required' });
        }

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        const isMatch = await comparePassword(password, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        const token = generateToken(user);

        res.json({
            success: true,
            message: 'Signed in successfully',
            data: { user: user.toJSON(), token },
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/auth/me
 * Return the currently authenticated user.
 */
async function getMe(req, res) {
    res.json({ success: true, data: { user: req.user } });
}

module.exports = { signup, signin, getMe };
