const axios = require('axios');
const cheerio = require('cheerio');

/**
 * Verify a company domain by scraping its website.
 * Returns a trust score and verification details.
 */
async function verifyCompanyDomain(domain) {
    const result = {
        hasValidWebsite: false,
        hasContactInfo: false,
        hasSocialPresence: false,
        pageTitle: '',
        trustScore: 0,
    };

    try {
        const normalizedDomain = domain.startsWith('http') ? domain : `https://${domain}`;
        const response = await axios.get(normalizedDomain, {
            timeout: 10000,
            headers: {
                'User-Agent':
                    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            maxRedirects: 5,
        });

        const $ = cheerio.load(response.data);
        result.hasValidWebsite = true;
        result.pageTitle = $('title').text().trim();

        // Check for contact information indicators
        const bodyText = $('body').text().toLowerCase();
        result.hasContactInfo =
            bodyText.includes('contact') ||
            bodyText.includes('email') ||
            bodyText.includes('phone') ||
            $('a[href^="mailto:"]').length > 0;

        // Check for social media presence
        result.hasSocialPresence =
            $('a[href*="linkedin"]').length > 0 ||
            $('a[href*="twitter"]').length > 0 ||
            $('a[href*="facebook"]').length > 0 ||
            $('a[href*="github"]').length > 0;

        // Calculate trust score based on signals
        let score = 0;
        if (result.hasValidWebsite) score += 40;
        if (result.hasContactInfo) score += 25;
        if (result.hasSocialPresence) score += 20;
        if (result.pageTitle.length > 3) score += 15;

        result.trustScore = score;
    } catch (error) {
        console.error(`Domain verification failed for ${domain}:`, error.message);
        result.trustScore = 0;
    }

    return result;
}

/**
 * Scrape a public GitHub profile for verification data.
 * Uses basic HTTP requests (no Puppeteer) for speed.
 * Falls back to the GitHub API if available.
 */
async function scrapeGitHubProfile(username) {
    const result = {
        username,
        exists: false,
        pinnedRepos: [],
        topLanguages: [],
        publicRepos: 0,
        followers: 0,
        bio: '',
    };

    try {
        // Use GitHub's public API — no auth required for public profiles
        const apiResponse = await axios.get(`https://api.github.com/users/${username}`, {
            timeout: 10000,
            headers: { Accept: 'application/vnd.github.v3+json' },
        });

        const userData = apiResponse.data;
        result.exists = true;
        result.publicRepos = userData.public_repos || 0;
        result.followers = userData.followers || 0;
        result.bio = userData.bio || '';

        // Fetch repos to determine top languages
        const reposResponse = await axios.get(
            `https://api.github.com/users/${username}/repos?sort=stars&per_page=10`,
            {
                timeout: 10000,
                headers: { Accept: 'application/vnd.github.v3+json' },
            }
        );

        const repos = reposResponse.data;
        result.pinnedRepos = repos.slice(0, 6).map((repo) => ({
            name: repo.name,
            description: repo.description || '',
            language: repo.language || 'Unknown',
            stars: repo.stargazers_count || 0,
        }));

        // Aggregate top languages
        const languageCounts = {};
        repos.forEach((repo) => {
            if (repo.language) {
                languageCounts[repo.language] = (languageCounts[repo.language] || 0) + 1;
            }
        });

        result.topLanguages = Object.entries(languageCounts)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([lang]) => lang);
    } catch (error) {
        console.error(`GitHub profile scrape failed for ${username}:`, error.message);
    }

    return result;
}

module.exports = { verifyCompanyDomain, scrapeGitHubProfile };
