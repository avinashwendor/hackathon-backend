const OpenAI = require('openai');

let openaiClient = null;

/**
 * Returns a singleton OpenAI client instance.
 * Lazy-initialized to allow env vars to load first.
 */
function getOpenAIClient() {
    if (openaiClient) {
        return openaiClient;
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        throw new Error('OPENAI_API_KEY environment variable is not set');
    }

    openaiClient = new OpenAI({ apiKey });
    return openaiClient;
}

module.exports = { getOpenAIClient };
