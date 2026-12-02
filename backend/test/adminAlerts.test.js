const assert = require('node:assert/strict');
const test = require('node:test');
const AdminAlert = require('../models/AdminAlert');
const { getEmailConfiguration, maskEmail, sendEmail } = require('../services/adminAlerts');

test('requires complete SMTP settings and masks admin alert recipients', async () => {
  const keys = [
    'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS',
    'ADMIN_ALERT_EMAIL_FROM', 'ADMIN_ALERT_EMAIL_TO'
  ];
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    keys.forEach(key => { delete process.env[key]; });
    assert.equal(getEmailConfiguration(), false);
    await assert.rejects(
      sendEmail({ subject: 'Test', message: 'Test only.' }),
      /Admin email alerts are not configured/
    );

    Object.assign(process.env, {
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'alerts@example.com',
      SMTP_PASS: 'not-a-real-password',
      ADMIN_ALERT_EMAIL_FROM: 'alerts@example.com',
      ADMIN_ALERT_EMAIL_TO: 'owner@example.com'
    });
    assert.equal(getEmailConfiguration(), true);
    assert.equal(maskEmail('owner@example.com'), 'o***@example.com');
  } finally {
    keys.forEach(key => {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    });
  }
});

test('admin alert records constrain delivery state and keep retry metadata', () => {
  const invalid = new AdminAlert({
    type: 'unknown',
    reference: 'MRC-123',
    subject: 'Test',
    message: 'Test',
    status: 'sent'
  });

  const errors = invalid.validateSync().errors;
  assert.ok(errors.type);
  assert.ok(errors.status);
  assert.equal(AdminAlert.schema.path('attempts').instance, 'Number');
  assert.equal(AdminAlert.schema.path('nextAttemptAt').instance, 'Date');
});
