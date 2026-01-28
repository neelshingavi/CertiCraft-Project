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
