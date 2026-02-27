const { processChat } = require('../services/chatbot.service');

/**
 * POST /api/chat
 * Process a chat message with the AI assistant.
 * Expects { messages: [{ role, content }] } in the request body.
 * The authenticated user (req.user) provides context for tool calling.
 */
async function sendMessage(req, res, next) {
    try {
        const { messages } = req.body;

        if (!messages || !Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'messages array is required and must not be empty',
            });
        }

        // Validate message format
        const isValid = messages.every(
            (m) => m.role && typeof m.content === 'string'
        );
        if (!isValid) {
            return res.status(400).json({
                success: false,
                message: 'Each message must have a role and content string',
            });
        }

        const response = await processChat(req.user, messages);

        res.json({ success: true, data: response });
    } catch (error) {
        next(error);
    }
}

module.exports = { sendMessage };
