const errorHandler = (err, req, res, next) => {
    console.error('🔥 Error:', err);

    const statusCode = err.statusCode || 500;
    const message = err.message || 'Internal Server Error';
    const isProduction = process.env.NODE_ENV === 'production';

    // In production, don't leak stack traces or internal implementation details
    // unless it's a known operational error (indicated by statusCode != 500)
    const response = {
        error: isProduction && statusCode === 500 ? 'Internal Server Error' : message,
        ...(isProduction ? {} : { stack: err.stack })
    };

    res.status(statusCode).json(response);
};

module.exports = errorHandler;
