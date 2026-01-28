require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { sequelize } = require('./models');
const { checkDbReady, setDbReady } = require('./middleware/dbReady');

const app = express();
app.use(cors({
  origin: (origin, callback) => {
    const allowedOrigins = ['http://localhost:5173', 'http://localhost:5174'];
    if (process.env.FRONTEND_URL) {
      allowedOrigins.push(process.env.FRONTEND_URL);
      // Remove trailing slash if present for robustness
      allowedOrigins.push(process.env.FRONTEND_URL.replace(/\/$/, ''));
    }

    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn('Blocked CORS origin:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoints (BEFORE db check middleware)
app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Database readiness guard - returns 503 if DB not ready
app.use(checkDbReady);

// initialize auth (Google OAuth)
require('./auth/passport')(app);
app.use('/auth', require('./routes/auth'));

// user auth routes
app.use('/api/auth', require('./routes/users'));

// basic route placeholders
app.get('/api', (req, res) => res.json({ message: 'CertiCraft API (Node/Express)' }));

// Register routes
app.use('/api/events', require('./routes/events'));
app.use('/api/events/:eventId/participants', require('./routes/participants'));
app.use('/api/events/:eventId/template', require('./routes/templates'));
app.use('/api/certificates', require('./routes/certificates'));
app.use('/api/collaboration', require('./routes/collaboration'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/users', require('./routes/users'));

// Global Error Handler (Must be last)
app.use(require('./middleware/errorHandler'));

const PORT = process.env.PORT || 8080;

// Start server IMMEDIATELY to satisfy Render port scan
const server = app.listen(PORT, () => console.log(`Server listening on ${PORT}`));

// Initialize database connection in background
async function start() {
  const MAX_RETRIES = 5;
  let retries = 0;

  while (retries < MAX_RETRIES) {
    try {
      console.log(`Database connection attempt ${retries + 1}/${MAX_RETRIES}...`);
      await sequelize.authenticate();
      console.log('✅ Database connected successfully.');

      // Sync models
      await sequelize.sync({ alter: true });
      console.log('✅ Database synced (alter: true)');

      // Mark database as ready - routes will now work
      setDbReady(true);

      // Run migrations in background (non-blocking)
      console.log('Running migrations...');
      const { exec } = require('child_process');
      exec('npx sequelize db:migrate', { cwd: __dirname + '/..' }, (error, stdout, stderr) => {
        if (error) {
          console.error(`Migration error: ${error.message}`);
          return;
        }
        if (stdout) console.log(`Migration: ${stdout}`);
        if (stderr && !stderr.includes('Sequelize CLI')) console.error(`Migration stderr: ${stderr}`);
      });

      break; // Success - exit retry loop

    } catch (err) {
      retries++;
      console.error(`❌ Database connection attempt ${retries}/${MAX_RETRIES} failed: ${err.message}`);

      if (retries === MAX_RETRIES) {
        console.error('🔴 All database connection attempts failed. Service will return 503 for DB-dependent routes.');
        // Don't crash - keep serving health checks and static responses
      } else {
        const waitTime = 5000 * retries; // Exponential backoff: 5s, 10s, 15s, 20s
        console.log(`Retrying in ${waitTime / 1000} seconds...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
  }

  // Log dynamic email feature status
  const dynamicEmailEnabled = process.env.ENABLE_DYNAMIC_EMAIL === 'true';
  const hasEncryptionKey = process.env.ENCRYPTION_KEY && process.env.ENCRYPTION_KEY.length === 64;

  if (dynamicEmailEnabled && hasEncryptionKey) {
    console.log('📧 Dynamic Email Feature: ENABLED');
  } else if (dynamicEmailEnabled && !hasEncryptionKey) {
    console.warn('⚠️  Dynamic Email Feature: ENABLED but ENCRYPTION_KEY missing/invalid');
  } else {
    console.log('📧 Dynamic Email Feature: DISABLED (set ENABLE_DYNAMIC_EMAIL=true to enable)');
  }
}

start();
