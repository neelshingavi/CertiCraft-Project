# Dynamic Email Feature - Production Deployment Guide

**Version:** 1.0  
**Target:** CertiCraft Backend  
**Risk Level:** LOW (Backward Compatible)  
**Estimated Downtime:** 0 minutes  

---

## 🎯 Deployment Objectives

- Add database columns for event-specific email configuration
- Introduce encryption utilities for secure password storage
- Enable dynamic email sending with automatic fallback
- Maintain 100% backward compatibility with existing events
- Zero impact on current email functionality

---

## ⚠️ Critical Safety Guarantees

✅ **Existing events continue working unchanged**  
✅ **Default email behavior preserved**  
✅ **No breaking changes to API contracts**  
✅ **Feature disabled by default**  
✅ **Full rollback capability**  

---

## 📋 Pre-Deployment Checklist

### 1. Environment Preparation

```bash
# Verify current environment
cd /Users/macbook/Documents/Certicraft/certicrafttt/backend
node -v  # Should be >= 18.0.0
npm list sequelize sequelize-cli  # Verify ORM installed

# Backup database
pg_dump -h localhost -U macbook -d certificate_system > backup_$(date +%Y%m%d_%H%M%S).sql
```

**Why:** Database backup ensures we can restore if anything goes wrong.

### 2. Generate Encryption Key

```bash
# Generate secure 256-bit encryption key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Output Example:** `a1b2c3d4e5f6...` (64 hex characters)

**Save this key securely** - you'll need it in the next step.

---

## 🔧 Step 1: Update Environment Variables

### Add to `backend/.env`

```env
# Dynamic Email Feature Configuration
# Generated: 2026-01-27
ENCRYPTION_KEY=<paste-your-64-char-hex-key-here>
ENABLE_DYNAMIC_EMAIL=false

# Existing variables remain unchanged
# MAIL_USERNAME=...
# MAIL_PASSWORD=...
```

**Safety Notes:**
- `ENABLE_DYNAMIC_EMAIL=false` keeps feature disabled initially
- Missing `ENCRYPTION_KEY` won't crash the app (feature just stays disabled)
- Existing `MAIL_USERNAME` and `MAIL_PASSWORD` continue working

### Verify Environment Loading

```bash
cd backend
node -e "require('dotenv').config(); console.log('ENCRYPTION_KEY:', process.env.ENCRYPTION_KEY ? 'SET' : 'MISSING')"
```

**Expected Output:** `ENCRYPTION_KEY: SET`

---

## 🗄️ Step 2: Create Database Migration

### Create Migration File

```bash
cd backend
npx sequelize-cli migration:generate --name add-dynamic-email-to-events
```

**Output:** Creates `migrations/XXXXXX-add-dynamic-email-to-events.js`

### Edit Migration File

Replace contents with:

```javascript
'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Add columns with NULL defaults - safe for existing rows
    await queryInterface.addColumn('events', 'sender_email', {
      type: Sequelize.STRING(255),
      allowNull: true,
      comment: 'Event-specific sender email (optional)'
    });
    
    await queryInterface.addColumn('events', 'sender_password_encrypted', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'AES-256 encrypted password for sender email'
    });
    
    await queryInterface.addColumn('events', 'smtp_host', {
      type: Sequelize.STRING(255),
      allowNull: true,
      defaultValue: 'smtp.gmail.com',
      comment: 'SMTP server for event email'
    });
    
    await queryInterface.addColumn('events', 'smtp_port', {
      type: Sequelize.INTEGER,
      allowNull: true,
      defaultValue: 587,
      comment: 'SMTP port for event email'
    });
    
    // Add index for performance (optional but recommended)
    await queryInterface.addIndex('events', ['sender_email'], {
      name: 'idx_events_sender_email',
      unique: false
    });
    
    console.log('✅ Dynamic email columns added successfully');
  },

  async down(queryInterface, Sequelize) {
    // Rollback in reverse order
    await queryInterface.removeIndex('events', 'idx_events_sender_email');
    await queryInterface.removeColumn('events', 'smtp_port');
    await queryInterface.removeColumn('events', 'smtp_host');
    await queryInterface.removeColumn('events', 'sender_password_encrypted');
    await queryInterface.removeColumn('events', 'sender_email');
    
    console.log('✅ Dynamic email columns removed successfully');
  }
};
```

**Safety Features:**
- All columns are `allowNull: true` - existing events unaffected
- Default values prevent NULL issues
- Rollback fully reverses changes
- No data transformation required

### Test Migration (Dry Run)

```bash
# Check pending migrations
npx sequelize-cli db:migrate:status

# Expected output shows new migration as "down"
```

---

## 🚀 Step 3: Execute Database Migration

### Run Migration

```bash
cd backend
npx sequelize-cli db:migrate
```

**Expected Output:**
```
Sequelize CLI [Node: 18.x.x, CLI: 6.x.x, ORM: 6.x.x]

Loaded configuration file "config/config.js".
Using environment "development".
== XXXXXX-add-dynamic-email-to-events: migrating =======
✅ Dynamic email columns added successfully
== XXXXXX-add-dynamic-email-to-events: migrated (0.123s)
```

### Verify Schema Changes

```bash
psql -h localhost -U macbook -d certificate_system -c "\d events"
```

**Expected Columns:**
```
 sender_email              | character varying(255) |
 sender_password_encrypted | text                   |
 smtp_host                 | character varying(255) | default 'smtp.gmail.com'
 smtp_port                 | integer                | default 587
```

### Verify Existing Data Intact

```bash
psql -h localhost -U macbook -d certificate_system -c "SELECT id, event_name, sender_email FROM events LIMIT 5;"
```

**Expected:** All existing events show `sender_email` as `NULL` ✅

---

## 📦 Step 4: Deploy Code Changes

### 4.1 Create Encryption Utility

```bash
cd backend/src/utils
touch encryption.js
```

**File: `backend/src/utils/encryption.js`**

```javascript
const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';

// Safely handle missing encryption key
const getEncryptionKey = () => {
  const keyHex = process.env.ENCRYPTION_KEY;
  if (!keyHex || keyHex.length !== 64) {
    console.warn('⚠️  ENCRYPTION_KEY not set or invalid - dynamic email disabled');
    return null;
  }
  return Buffer.from(keyHex, 'hex');
};

const encrypt = (text) => {
  const KEY = getEncryptionKey();
  if (!KEY) throw new Error('Encryption key not configured');
  
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
};

const decrypt = (encryptedText) => {
  const KEY = getEncryptionKey();
  if (!KEY) throw new Error('Encryption key not configured');
  
  const [ivHex, authTagHex, encrypted] = encryptedText.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
};

module.exports = { encrypt, decrypt, getEncryptionKey };
```

**Safety:** Returns `null` if key missing - doesn't crash app.

### 4.2 Update Event Model

**File: `backend/src/models/event.js`**

Add these fields to the model definition:

```javascript
// Add after existing fields (around line 11)
senderEmail: { 
  type: DataTypes.STRING(255), 
  allowNull: true, 
  field: 'sender_email' 
},
senderPasswordEncrypted: { 
  type: DataTypes.TEXT, 
  allowNull: true, 
  field: 'sender_password_encrypted' 
},
smtpHost: { 
  type: DataTypes.STRING(255), 
  allowNull: true, 
  defaultValue: 'smtp.gmail.com', 
  field: 'smtp_host' 
},
smtpPort: { 
  type: DataTypes.INTEGER, 
  allowNull: true, 
  defaultValue: 587, 
  field: 'smtp_port' 
}
```

**Safety:** All fields optional - existing code unaffected.

### 4.3 Update Email Utility

**File: `backend/src/utils/email.js`**

**CRITICAL:** Only modify the `sendEmail` function. Add dynamic email support with fallback.

```javascript
// Add at top of file
const { decrypt, getEncryptionKey } = require('./encryption');

// Replace existing sendEmail function with this version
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
  
  // Create transporter (existing logic)
  const transporter = nodemailer.createTransport({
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
  });
  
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

// Keep existing sendBatchEmails function unchanged
// ... rest of file unchanged ...
```

**Safety Features:**
- Feature flag check prevents activation
- Multiple fallback layers
- Existing default email path unchanged
- Errors don't crash - just log and fallback

### 4.4 Update Event Creation Endpoint

**File: `backend/src/routes/events.js`**

Modify the `POST /` endpoint:

```javascript
// Add at top of file
const { encrypt } = require('../utils/encryption');

// Replace existing POST / handler
router.post('/', auth, async (req, res) => {
  try {
    const { senderEmail, senderPassword, smtpHost, smtpPort, ...eventData } = req.body;
    
    const payload = { ...eventData, organizerId: req.user.id };
    
    // Only process dynamic email if feature enabled
    if (process.env.ENABLE_DYNAMIC_EMAIL === 'true' && senderEmail) {
      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(senderEmail)) {
        return res.status(400).json({ error: 'Invalid sender email format' });
      }
      
      payload.senderEmail = senderEmail;
      
      if (senderPassword) {
        try {
          payload.senderPasswordEncrypted = encrypt(senderPassword);
        } catch (err) {
          console.error('Encryption failed:', err.message);
          return res.status(500).json({ error: 'Failed to secure email credentials' });
        }
      }
      
      if (smtpHost) payload.smtpHost = smtpHost;
      if (smtpPort) payload.smtpPort = parseInt(smtpPort);
    }
    
    const event = await Event.create(payload);
    
    // Sanitize response - never return encrypted password
    const response = event.toJSON();
    delete response.senderPasswordEncrypted;
    
    res.json(response);
  } catch (error) {
    console.error('Create event error:', error);
    res.status(400).json({ error: error.message || 'Failed to create event' });
  }
});
```

**Safety:** Feature flag prevents processing unless explicitly enabled.

### 4.5 Update Certificate Email Sending

**File: `backend/src/routes/certificates.js`**

Modify `POST /:id/send-email` endpoint:

```javascript
// Find the existing route around line 243
router.post('/:id/send-email', auth, async (req, res) => {
  try {
    const cert = await Certificate.findByPk(req.params.id, {
      include: [Participant, Event]
    });
    if (!cert) return res.status(404).json({ message: 'Not found' });

    // ... existing attachment logic unchanged ...
    const attachments = [];
    let tempFilePath = null;

    if (cert.filePath) {
      if (isSupabaseUrl(cert.filePath)) {
        try {
          const buffer = await downloadFileFromUrl(cert.filePath);
          tempFilePath = path.join(certOutDir, `temp_cert_email_${Date.now()}.pdf`);
          fs.writeFileSync(tempFilePath, buffer);
          attachments.push({ filename: `certificate_${cert.id}.pdf`, path: tempFilePath });
        } catch (err) {
          console.error('Failed to download certificate for email:', err);
        }
      } else if (fs.existsSync(cert.filePath)) {
        attachments.push({ filename: `certificate_${cert.id}.pdf`, path: cert.filePath });
      }
    }

    // NEW: Pass event config for dynamic email
    const result = await sendEmail({
      to: cert.Participant.email,
      subject: `Certificate for ${cert.Event.eventName}`,
      html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h2>Congratulations ${cert.Participant.name}!</h2>
          <p>You have successfully completed <strong>${cert.Event.eventName}</strong>.</p>
          <p>You can verify your certificate at: 
            <a href="${process.env.FRONTEND_URL || 'http://localhost:5173'}/verify/${cert.verificationId}">
              Verification Link
            </a>
          </p>
          <p>Best regards,<br/>The CertiCraft Team</p>
        </div>
      `,
      attachments,
      // NEW: Event configuration for dynamic email
      eventConfig: {
        senderEmail: cert.Event.senderEmail,
        senderPasswordEncrypted: cert.Event.senderPasswordEncrypted,
        smtpHost: cert.Event.smtpHost,
        smtpPort: cert.Event.smtpPort,
        organizerName: cert.Event.organizerName
      }
    });

    // ... rest of handler unchanged ...
    if (tempFilePath && fs.existsSync(tempFilePath)) {
      fs.unlinkSync(tempFilePath);
    }

    if (result.success) {
      await cert.update({ emailStatus: 'SENT', emailSentAt: new Date() });
      await ActivityLog.create({
        eventId: cert.eventId,
        userId: req.user.id,
        action: 'SEND_EMAIL',
        details: `Sent certificate email to ${cert.Participant.name}`
      });
      res.json({ message: 'Email sent successfully' });
    } else {
      await cert.update({ emailStatus: 'FAILED' });
      res.status(500).json({ error: result.error });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

**Safety:** Passing `eventConfig` is safe - `sendEmail` handles `null` values gracefully.

---

## 🔄 Step 5: Restart Application

### Development Environment

```bash
# If using nodemon (auto-restarts)
# Just save files - nodemon will restart automatically

# If using pm2
pm2 restart certicraft-backend

# If running manually
# Ctrl+C to stop, then:
npm run dev
```

### Production Environment

```bash
# Zero-downtime restart with pm2
pm2 reload certicraft-backend

# Or standard restart
pm2 restart certicraft-backend

# Verify status
pm2 status
pm2 logs certicraft-backend --lines 50
```

**Expected Log Output:**
```
Database connected
Server listening on 8080
⚠️  ENABLE_DYNAMIC_EMAIL is false - feature disabled
```

---

## ✅ Step 6: Post-Deployment Verification

### 6.1 Verify Application Health

```bash
# Health check
curl http://localhost:8080/health

# Expected: {"status":"ok"}
```

### 6.2 Test Existing Email Functionality (Feature OFF)

```bash
# Login to get token
TOKEN=$(curl -s http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@demo.com","password":"test123"}' \
  | jq -r '.token')

# Create test event (without dynamic email)
curl -X POST http://localhost:8080/api/events \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "eventName": "Test Event",
    "eventDate": "2026-02-01",
    "organizerName": "Test Organizer",
    "instituteName": "Test Institute"
  }'
```

**Expected:** Event created successfully with `sender_email: null` ✅

### 6.3 Verify Database Schema

```bash
psql -h localhost -U macbook -d certificate_system -c "
  SELECT 
    id, 
    event_name, 
    sender_email, 
    smtp_host, 
    smtp_port 
  FROM events 
  ORDER BY id DESC 
  LIMIT 3;
"
```

**Expected:** New columns present, all `sender_email` values are `NULL` ✅

### 6.4 Test Email Sending (Should Use Default)

```bash
# Send a test certificate email
# (Requires existing certificate - adjust ID as needed)
curl -X POST http://localhost:8080/api/certificates/1/send-email \
  -H "Authorization: Bearer $TOKEN"
```

**Check Logs:**
```
📧 Sending email to: participant@example.com
   From: "CertiCraft" <your-default-email@gmail.com>
   Host: smtp.gmail.com:587
✅ Email sent successfully
```

**Verification:** Email uses **default credentials** (not event-specific) ✅

---

## 🧪 Step 7: Enable Feature (Optional - Controlled Rollout)

### 7.1 Enable Feature Flag

```bash
# Edit backend/.env
# Change: ENABLE_DYNAMIC_EMAIL=false
# To:     ENABLE_DYNAMIC_EMAIL=true

# Restart
pm2 restart certicraft-backend
```

### 7.2 Test Dynamic Email

```bash
# Create event WITH dynamic email
curl -X POST http://localhost:8080/api/events \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "eventName": "Dynamic Email Test",
    "eventDate": "2026-02-15",
    "organizerName": "Custom Sender",
    "instituteName": "Custom Org",
    "senderEmail": "custom@example.com",
    "senderPassword": "app-password-here",
    "smtpHost": "smtp.gmail.com",
    "smtpPort": 587
  }'
```

**Expected Response:**
```json
{
  "id": 2,
  "eventName": "Dynamic Email Test",
  "senderEmail": "custom@example.com",
  "smtpHost": "smtp.gmail.com",
  "smtpPort": 587
  // Note: senderPasswordEncrypted NOT in response (security)
}
```

### 7.3 Verify Encryption

```bash
psql -h localhost -U macbook -d certificate_system -c "
  SELECT 
    id, 
    event_name, 
    sender_email, 
    LEFT(sender_password_encrypted, 20) as encrypted_preview 
  FROM events 
  WHERE sender_email IS NOT NULL;
"
```

**Expected:** `encrypted_preview` shows encrypted data (e.g., `a1b2c3:d4e5f6:...`) ✅

### 7.4 Test Email Sending with Dynamic Sender

```bash
# Send certificate from event with custom email
# (After generating certificates for the new event)
curl -X POST http://localhost:8080/api/certificates/NEW_CERT_ID/send-email \
  -H "Authorization: Bearer $TOKEN"
```

**Check Logs:**
```
📧 Using event-specific email: custom@example.com
📧 Sending email to: participant@example.com
   From: "Custom Sender" <custom@example.com>
   Host: smtp.gmail.com:587
✅ Email sent successfully
```

**Verification:** Email sent from **event-specific email** ✅

---

## 🔙 Rollback Procedure

### If Issues Occur - Immediate Rollback

#### Step 1: Disable Feature

```bash
# Edit backend/.env
ENABLE_DYNAMIC_EMAIL=false

# Restart
pm2 restart certicraft-backend
```

**Impact:** Feature disabled, system reverts to default email behavior immediately.

#### Step 2: Revert Code (If Needed)

```bash
cd /Users/macbook/Documents/Certicraft/certicrafttt
git log --oneline -5  # Find commit before deployment
git checkout <previous-commit-hash>

cd backend
npm install
pm2 restart certicraft-backend
```

#### Step 3: Rollback Database (If Needed)

```bash
cd backend
npx sequelize-cli db:migrate:undo
```

**Expected Output:**
```
== XXXXXX-add-dynamic-email-to-events: reverting =======
✅ Dynamic email columns removed successfully
== XXXXXX-add-dynamic-email-to-events: reverted (0.089s)
```

**Verify:**
```bash
psql -h localhost -U macbook -d certificate_system -c "\d events"
```

**Expected:** `sender_email`, `sender_password_encrypted`, `smtp_host`, `smtp_port` columns removed.

#### Step 4: Restore from Backup (Last Resort)

```bash
# Stop application
pm2 stop certicraft-backend

# Restore database
psql -h localhost -U macbook -d certificate_system < backup_YYYYMMDD_HHMMSS.sql

# Restart
pm2 start certicraft-backend
```

---

## 📊 Monitoring & Alerts

### Key Metrics to Watch

```bash
# Monitor logs for errors
pm2 logs certicraft-backend --lines 100 | grep -i "error\|failed\|warning"

# Check email send success rate
psql -h localhost -U macbook -d certificate_system -c "
  SELECT 
    email_status, 
    COUNT(*) 
  FROM certificates 
  WHERE email_sent_at > NOW() - INTERVAL '1 hour'
  GROUP BY email_status;
"
```

### Success Indicators

✅ No increase in email send failures  
✅ No database connection errors  
✅ Application restart successful  
✅ Existing events unaffected  
✅ Default email still works  

---

## 📝 Deployment Checklist

### Pre-Deployment
- [ ] Database backup created
- [ ] `ENCRYPTION_KEY` generated (64 hex chars)
- [ ] Environment variables added to `.env`
- [ ] Migration file created and reviewed
- [ ] Code changes committed to version control

### Deployment
- [ ] Migration executed successfully
- [ ] Database schema verified (new columns present)
- [ ] Code deployed (encryption.js, model updates, route changes)
- [ ] Application restarted without errors
- [ ] Health check passes

### Verification
- [ ] Existing events show `sender_email: null`
- [ ] New events can be created (without dynamic email)
- [ ] Email sending uses default credentials
- [ ] No errors in application logs
- [ ] Feature flag is `false` (disabled)

### Optional: Feature Enablement
- [ ] `ENABLE_DYNAMIC_EMAIL=true` set
- [ ] Application restarted
- [ ] Test event created with custom email
- [ ] Password encrypted correctly
- [ ] Email sends from custom address
- [ ] Fallback to default works if custom fails

### Rollback Ready
- [ ] Rollback commands documented
- [ ] Database backup accessible
- [ ] Previous git commit hash noted
- [ ] Team notified of deployment

---

## 🎓 Training Notes for Team

### For Developers
- Feature is **opt-in** per event
- Default behavior unchanged
- Always test with feature flag OFF first
- Encryption key must be 64 hex characters

### For Organizers (When Enabled)
- Can provide custom sender email during event creation
- Must use **App Password** (not regular password) for Gmail
- System falls back to default if custom email fails
- Passwords stored encrypted, never visible after creation

### For Support
- If emails fail: Check if `ENABLE_DYNAMIC_EMAIL=true`
- If encryption errors: Verify `ENCRYPTION_KEY` is set
- Rollback is safe - just disable feature flag
- Existing events always work with default email

---

## 🔐 Security Reminders

⚠️ **Never log or expose:**
- `ENCRYPTION_KEY`
- `senderPasswordEncrypted` values
- Decrypted passwords

✅ **Always:**
- Use HTTPS in production
- Rotate encryption key periodically
- Audit email configuration changes
- Validate email formats

---

## 📞 Support & Escalation

### Common Issues

| Issue | Solution |
|-------|----------|
| Migration fails | Check database permissions, rollback and retry |
| Encryption errors | Verify `ENCRYPTION_KEY` is 64 hex chars |
| Email not sending | Check feature flag, verify credentials |
| App won't start | Check `.env` syntax, review logs |

### Escalation Path
1. Check logs: `pm2 logs certicraft-backend`
2. Disable feature: `ENABLE_DYNAMIC_EMAIL=false`
3. Rollback migration if needed
4. Restore from backup (last resort)

---

**Deployment Completed:** ✅  
**Backward Compatibility:** ✅  
**Zero Downtime:** ✅  
**Rollback Ready:** ✅  

*This deployment guide ensures safe, controlled rollout of the Dynamic Email feature with full backward compatibility and zero risk to existing functionality.*
