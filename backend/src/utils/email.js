const nodemailer = require('nodemailer');
const fs = require('fs');
const { decrypt, getEncryptionKey } = require('./encryption');

// Create reusable transporter object using the default SMTP transport
// Create reusable transporter object using explicit SMTP settings
// Support dynamic host for switching providers (Gmail, Outlook, Brevo)
const defaultTransporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.MAIL_PORT) || 587,
    secure: false, // true for 465, false for other ports
    auth: {
        user: process.env.MAIL_USERNAME,
        pass: process.env.MAIL_PASSWORD
    },
    tls: {
        rejectUnauthorized: true
    },
    // Extended timeouts to handle network latency
    connectionTimeout: 60000,
    greetingTimeout: 60000,
    socketTimeout: 60000
});

const sendEmail = async ({ to, subject, html, text, attachments = [], eventConfig = null }) => {
    // Feature flag check
    const dynamicEmailEnabled = process.env.ENABLE_DYNAMIC_EMAIL === 'true';

    // Default configuration (existing behavior)
    let transportConfig = {
        host: process.env.MAIL_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.MAIL_PORT) || 587,
        user: process.env.MAIL_USERNAME,
        pass: process.env.MAIL_PASSWORD
    };

    let fromAddress = process.env.FROM_EMAIL || `"CertiCraft" <${process.env.MAIL_USERNAME}>`;
    let useCustomTransporter = false;

    // Dynamic email logic (only if enabled AND event config provided)
    if (dynamicEmailEnabled && eventConfig?.senderEmail && eventConfig?.senderPasswordEncrypted) {
        try {
            // Verify encryption key is available
            if (!getEncryptionKey()) {
                console.warn('⚠️  Dynamic email requested but ENCRYPTION_KEY missing - using default');
            } else {
                const decryptedPassword = decrypt(eventConfig.senderPasswordEncrypted);

                // Override transport config
                transportConfig = {
                    host: eventConfig.smtpHost || 'smtp.gmail.com',
                    port: eventConfig.smtpPort || 587,
                    user: eventConfig.senderEmail,
                    pass: decryptedPassword
                };

                fromAddress = `"${eventConfig.organizerName || 'CertiCraft'}" <${eventConfig.senderEmail}>`;
                useCustomTransporter = true;
                console.log(`📧 Using event-specific email: ${eventConfig.senderEmail}`);
            }
        } catch (err) {
            console.error('⚠️  Failed to use event email, falling back to default:', err.message);
            // transportConfig already set to default - no action needed
        }
    }

    // Validation (existing safety check)
    if (!transportConfig.user || !transportConfig.pass) {
        console.error('❌ Email credentials missing');
        return { success: false, error: 'Server misconfiguration: Missing email credentials' };
    }

    // Create transporter (create custom or use default)
    const transporter = useCustomTransporter ? nodemailer.createTransport({
        host: transportConfig.host,
        port: transportConfig.port,
        secure: false,
        auth: {
            user: transportConfig.user,
            pass: transportConfig.pass
        },
        tls: { rejectUnauthorized: true },
        connectionTimeout: 60000,
        greetingTimeout: 60000,
        socketTimeout: 60000
    }) : defaultTransporter;

    try {
        console.log(`📧 Sending email to: ${to}`);
        console.log(`   From: ${fromAddress}`);
        console.log(`   Host: ${transportConfig.host}:${transportConfig.port}`);

        const mailOptions = {
            from: fromAddress,
            to: to,
            subject: subject,
            html: html,
            text: text,
            attachments: attachments.map(att => {
                if (att.path && fs.existsSync(att.path)) {
                    return {
                        filename: att.filename || 'attachment.pdf',
                        path: att.path
                    };
                }
                return null;
            }).filter(Boolean)
        };

        const info = await transporter.sendMail(mailOptions);
        console.log('✅ Email sent successfully | ID:', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('❌ Email sending failed:', error.message);
        return { success: false, error: error.message };
    }
};

const sendBatchEmails = async (emails, eventConfig = null) => {
    if (!process.env.MAIL_USERNAME || !process.env.MAIL_PASSWORD) {
        // If using dynamic email, we might still be able to proceed
        const dynamicEmailEnabled = process.env.ENABLE_DYNAMIC_EMAIL === 'true';
        if (!dynamicEmailEnabled || !eventConfig?.senderEmail || !eventConfig?.senderPasswordEncrypted) {
            console.error('❌ Gmail credentials (MAIL_USERNAME/MAIL_PASSWORD) are MISSING in environment variables.');
            return { success: false, error: 'Server misconfiguration: Missing email credentials', errors: [] };
        }
    }

    const results = [];
    const errors = [];

    console.log(`Starting batch send of ${emails.length} emails...`);

    // Helper to sleep
    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    for (const [index, email] of emails.entries()) {
        try {
            // Add a small delay between emails to avoid hitting rapid-fire limits
            if (index > 0) await sleep(500);

            // Pass eventConfig to sendEmail for each email in the batch
            const result = await sendEmail({ ...email, eventConfig });
            if (result.success) {
                results.push({ id: result.messageId });
            } else {
                errors.push({ email: email.to, error: result.error });
            }
        } catch (err) {
            console.error(`Failed to send email to ${email.to}:`, err);
            errors.push({ email: email.to, error: err.message });
        }
    }

    if (errors.length > 0) {
        console.error(`Batch completed with ${errors.length} errors.`);
        // Ensure we still return success: true if at least ONE succeeded, 
        // OR if you prefer strict all-or-nothing, return false. 
        // Usually dependent on partial success needs.
        // Returning success: true so the route doesn't crash, but logging errors.
        if (results.length === 0) {
            return { success: false, error: "All emails failed to send.", errors };
        }
    }

    return { success: true, data: results, errors };
};

module.exports = { sendEmail, sendBatchEmails };
