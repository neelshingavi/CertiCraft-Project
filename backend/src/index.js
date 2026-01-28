require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { sequelize } = require('./models');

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

app.get('/health', (req, res) => res.json({ status: 'ok' }));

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

const server = app.listen(PORT, () => console.log(`Server listening on ${PORT}`));

async function start() {
  try {
    // Attempt DB connection with retries (useful for Supabase cold starts)
    const MAX_RETRIES = 3;
    let retries = 0;
    while (retries < MAX_RETRIES) {
      try {
        await sequelize.authenticate();
        console.log('Database connected successfully.');
        break;
      } catch (err) {
        retries++;
        console.error(`Database connection attempt ${retries}/${MAX_RETRIES} failed: ${err.message}`);
        if (retries === MAX_RETRIES) {
          console.error('All database connection attempts failed.');
        } else {
          console.log('Retrying in 5 seconds...');
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }
    }

    // Sync models - only if connected
    try {
      await sequelize.sync({ alter: true });
      console.log('Database synced (alter: true)');

      // Run migrations explicitly (in background)
      console.log('Running migrations...');
      const { exec } = require('child_process');
      exec('npx sequelize db:migrate', (error, stdout, stderr) => {
        if (error) {
          console.error(`Migration error: ${error.message}`);
          return;
        }
        if (stderr) {
          console.error(`Migration stderr: ${stderr}`);
        }
        console.log(`Migration stdout: ${stdout}`);
      });

    } catch (syncErr) {
      console.error('Model sync failed (continuing startup):', syncErr.message);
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

  } catch (err) {
    console.error('Database connection/sync failed:', err.message);
  }
}

start();
