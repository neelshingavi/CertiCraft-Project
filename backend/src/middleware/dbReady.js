/**
 * Middleware to check if database connection is ready.
 * Returns 503 (Service Unavailable) if DB is not connected yet.
 */

let isDbReady = false;

const setDbReady = (ready) => {
    isDbReady = ready;
    console.log(`Database ready state: ${ready}`);
};

const checkDbReady = (req, res, next) => {
    // Allow health check to pass without DB
    if (req.path === '/health' || req.path === '/api/health') {
        return next();
    }

    if (!isDbReady) {
        return res.status(503).json({
            error: 'Service temporarily unavailable - database connection pending',
            retryAfter: 5
        });
    }

    next();
};

module.exports = { checkDbReady, setDbReady };
