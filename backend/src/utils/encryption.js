const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';

// Safely handle missing encryption key
const getEncryptionKey = () => {
  const keyHex = process.env.ENCRYPTION_KEY;
  if (!keyHex || keyHex.length !== 64) {
    console.warn('⚠️  ENCRYPTION_KEY not set or invalid - dynamic email disabled');
    return null;
  }
  return Buffer.from(keyHex, 'hex');
};

const encrypt = (text) => {
  const KEY = getEncryptionKey();
  if (!KEY) throw new Error('Encryption key not configured');
  
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
};

const decrypt = (encryptedText) => {
  const KEY = getEncryptionKey();
  if (!KEY) throw new Error('Encryption key not configured');
  
  const [ivHex, authTagHex, encrypted] = encryptedText.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
};

module.exports = { encrypt, decrypt, getEncryptionKey };
