'use strict';

/**
 * Fixes Supabase security warning by enabling RLS on the internal SequelizeMeta table.
 * This prevents the table from being potentially exposed via Supabase's auto-generated APIs.
 */
module.exports = {
    async up(queryInterface, Sequelize) {
        try {
            // Enable Row Level Security on the migrations tracking table
            // By default, no policies means no public access via Supabase Client (which is good for an admin table)
            await queryInterface.sequelize.query('ALTER TABLE "SequelizeMeta" ENABLE ROW LEVEL SECURITY;');
            console.log('✅ Enabled RLS on SequelizeMeta');
        } catch (error) {
            console.warn('⚠️ Could not enable RLS on SequelizeMeta (table might not exist yet or permissions issue):', error.message);
        }
    },

    async down(queryInterface, Sequelize) {
        try {
            await queryInterface.sequelize.query('ALTER TABLE "SequelizeMeta" DISABLE ROW LEVEL SECURITY;');
        } catch (error) {
            console.warn('⚠️ Could not disable RLS on SequelizeMeta:', error.message);
        }
    }
};
