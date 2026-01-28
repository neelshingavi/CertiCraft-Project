module.exports = (sequelize) => {
  const { DataTypes } = require('sequelize');
  const Event = sequelize.define('Event', {
    id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
    eventName: { type: DataTypes.STRING, allowNull: false, field: 'event_name' },
    eventDate: { type: DataTypes.DATEONLY, allowNull: false, field: 'event_date' },
    organizerName: { type: DataTypes.STRING, allowNull: false, field: 'organizer_name' },
    instituteName: { type: DataTypes.STRING, allowNull: true, field: 'institute_name' },
    organizerId: { type: DataTypes.BIGINT, allowNull: false, field: 'organizer_id' },
    // Dynamic Email Configuration Fields
    senderEmail: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'sender_email'
    },
    senderPasswordEncrypted: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'sender_password_encrypted'
    },
    smtpHost: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: 'smtp.gmail.com',
      field: 'smtp_host'
    },
    smtpPort: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 587,
      field: 'smtp_port'
    },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'created_at' },
    updatedAt: { type: DataTypes.DATE, allowNull: true, field: 'updated_at' }
  }, {
    tableName: 'events',
    timestamps: false
  });
  return Event;
};