'use strict';

module.exports = {
    async up(queryInterface, Sequelize) {
        const tableInfo = await queryInterface.describeTable('events');

        if (!tableInfo.sender_email) {
            await queryInterface.addColumn('events', 'sender_email', {
                type: Sequelize.STRING(255),
                allowNull: true,
                comment: 'Event-specific sender email (optional)'
            });
        }

        if (!tableInfo.sender_password_encrypted) {
            await queryInterface.addColumn('events', 'sender_password_encrypted', {
                type: Sequelize.TEXT,
                allowNull: true,
                comment: 'AES-256 encrypted password for sender email'
            });
        }

        if (!tableInfo.smtp_host) {
            await queryInterface.addColumn('events', 'smtp_host', {
                type: Sequelize.STRING(255),
                allowNull: true,
                defaultValue: 'smtp.gmail.com',
                comment: 'SMTP server for event email'
            });
        }

        if (!tableInfo.smtp_port) {
            await queryInterface.addColumn('events', 'smtp_port', {
                type: Sequelize.INTEGER,
                allowNull: true,
                defaultValue: 587,
                comment: 'SMTP port for event email'
            });
        }

        try {
            await queryInterface.addIndex('events', ['sender_email'], {
                name: 'idx_events_sender_email',
                unique: false
            });
        } catch (e) {
            console.log('Skipping index creation: already exists or other error', e.message);
        }

        console.log('✅ Dynamic email columns check/update completed');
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
