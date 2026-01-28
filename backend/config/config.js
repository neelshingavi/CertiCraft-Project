require('dotenv').config();

const dbConfig = {
    username: process.env.DB_USER || 'macbook',
    password: process.env.DB_PASSWORD || 'changeme',
    database: process.env.DB_NAME || 'certificate_system',
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    dialect: 'postgres',
    dialectOptions: process.env.DB_HOST === 'localhost' ? {} : {
        ssl: {
            require: true,
            rejectUnauthorized: false
        },
        connectTimeout: 60000 // 60s timeout for migration connections
    },
    pool: {
        max: 2,
        min: 0,
        acquire: 60000,
        idle: 10000
    },
    logging: false
};

// If DATABASE_URL is present, use it (overrides other settings in some setups, but here we construct explicit config)
if (process.env.DATABASE_URL) {
    Object.assign(dbConfig, {
        use_env_variable: 'DATABASE_URL'
    });
}

module.exports = {
    development: dbConfig,
    test: dbConfig,
    production: dbConfig
};
