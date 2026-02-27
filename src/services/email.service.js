const nodemailer = require('nodemailer');

/**
 * Create a reusable transporter.
 *
 * In production, configure SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS.
 * For hackathon / development, Nodemailer's built-in Ethereal test account
 * is generated on-the-fly when SMTP_HOST is not set — emails are captured
 * at https://ethereal.email so you can verify delivery without a real inbox.
 */
let _transporter = null;

async function getTransporter() {
    if (_transporter) return _transporter;

    if (process.env.SMTP_HOST) {
        _transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: parseInt(process.env.SMTP_PORT, 10) || 587,
            secure: process.env.SMTP_SECURE === 'true',
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            },
        });
    } else {
        // Ethereal test account — emails captured for viewing, not delivered
        const testAccount = await nodemailer.createTestAccount();
        _transporter = nodemailer.createTransport({
            host: 'smtp.ethereal.email',
            port: 587,
            secure: false,
            auth: { user: testAccount.user, pass: testAccount.pass },
        });
    }

    return _transporter;
}

/**
 * Send a hire / outreach email to a candidate.
 *
 * @param {Object} options
 * @param {string} options.to           Candidate email
 * @param {string} options.candidateName
 * @param {string} options.jobTitle
 * @param {string} options.companyName
 * @param {string} options.recruiterName
 * @param {string} [options.message]    Optional custom message
 * @returns {{ success: boolean, previewUrl?: string }}
 */
async function sendHireEmail({ to, candidateName, jobTitle, companyName, recruiterName, message }) {
    const transporter = await getTransporter();
    const fromLabel = process.env.EMAIL_FROM || `"${companyName} Hiring" <hiring@${companyName.toLowerCase().replace(/\s+/g, '')}.com>`;

    const htmlBody = `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background: #1a1a2e; color: #e0e0e0; border-radius: 12px;">
        <div style="text-align: center; padding: 20px 0; border-bottom: 1px solid rgba(255,255,255,0.08); margin-bottom: 24px;">
            <h1 style="margin: 0; font-size: 24px; background: linear-gradient(135deg, #667eea, #764ba2); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">
                🎉 You've Been Shortlisted!
            </h1>
        </div>

        <p style="font-size: 16px; line-height: 1.6;">
            Hi <strong>${candidateName}</strong>,
        </p>

        <p style="font-size: 15px; line-height: 1.6; color: #b0b0b0;">
            Great news! Based on your interview performance and skill profile, we'd like to move forward with you for the 
            <strong style="color: #667eea;">${jobTitle}</strong> position at <strong>${companyName}</strong>.
        </p>

        ${message ? `
        <div style="background: rgba(255,255,255,0.04); border-left: 3px solid #667eea; padding: 12px 16px; border-radius: 0 8px 8px 0; margin: 20px 0;">
            <p style="margin: 0; font-size: 14px; color: #c0c0c0; font-style: italic;">"${message}"</p>
            <p style="margin: 4px 0 0; font-size: 12px; color: #808080;">— ${recruiterName}</p>
        </div>` : ''}

        <p style="font-size: 15px; line-height: 1.6; color: #b0b0b0;">
            Our team will be reaching out shortly with the next steps. In the meantime, feel free to reply to this email with any questions.
        </p>

        <div style="text-align: center; margin: 32px 0;">
            <p style="font-size: 13px; color: #666; margin: 0;">Best regards,</p>
            <p style="font-size: 15px; font-weight: 600; margin: 4px 0;">${recruiterName}</p>
            <p style="font-size: 13px; color: #888; margin: 0;">${companyName}</p>
        </div>

        <hr style="border: none; border-top: 1px solid rgba(255,255,255,0.06); margin: 20px 0;" />
        <p style="font-size: 11px; color: #555; text-align: center;">
            This email was sent via our AI Interview Platform. If you received this in error, please ignore it.
        </p>
    </div>`;

    const info = await transporter.sendMail({
        from: fromLabel,
        to,
        subject: `🎉 You've been shortlisted for ${jobTitle} at ${companyName}!`,
        html: htmlBody,
    });

    // For Ethereal test accounts, generate a preview URL
    const previewUrl = nodemailer.getTestMessageUrl(info) || null;

    return { success: true, messageId: info.messageId, previewUrl };
}

module.exports = { sendHireEmail };
