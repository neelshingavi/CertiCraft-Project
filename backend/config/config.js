require('dotenv').config();

/**
 * Sequelize CLI configuration.
 * 
 * IMPORTANT: When DATABASE_URL is set (production), we use use_env_variable
 * to let Sequelize parse the connection string automatically.
 * 
 * When DATABASE_URL is NOT set (development), we use explicit config.
 */

const baseConfig = {
    dialect: 'postgres',
    logging: false,
    pool: {
        max: 2,
        min: 0,
        acquire: 120000,  // 2 minutes to acquire
        idle: 10000
    }
};

const sslConfig = {
    ssl: {
        require: true,
        rejectUnauthorized: false
    },
    connectTimeout: 120000
};

// Production: Use DATABASE_URL directly
const productionConfig = process.env.DATABASE_URL ? {
    use_env_variable: 'DATABASE_URL',
    dialect: 'postgres',
    logging: false,
    dialectOptions: sslConfig,
    pool: baseConfig.pool
} : {
    // Fallback if someone runs production without DATABASE_URL
    ...baseConfig,
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'certificate_system',
    dialectOptions: process.env.DB_HOST === 'localhost' ? {} : sslConfig
};

// Development: Local postgres
const developmentConfig = {
    ...baseConfig,
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    username: process.env.DB_USER || 'macbook',
    password: process.env.DB_PASSWORD || 'changeme',
    database: process.env.DB_NAME || 'certificate_system',
    dialectOptions: {}
};

module.exports = {
    development: developmentConfig,
    test: developmentConfig,
    production: productionConfig
};
