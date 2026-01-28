#!/usr/bin/env node

/**
 * Generate a secure 256-bit encryption key for the Dynamic Email feature.
 * Run: node scripts/generate-encryption-key.js
 */

const crypto = require('crypto');

const key = crypto.randomBytes(32).toString('hex');

console.log('\n🔐 Generated Encryption Key for Dynamic Email Feature\n');
console.log('Add this to your .env file:');
console.log('─'.repeat(50));
console.log(`ENCRYPTION_KEY=${key}`);
console.log('─'.repeat(50));
console.log('\n⚠️  Keep this key secure! Do not commit it to version control.');
console.log('📋 Copy the line above and paste it into your backend/.env file.\n');
