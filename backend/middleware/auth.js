const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  return typeof secret === 'string' && secret.length >= 32 ? secret : null;
};

const authenticateUser = (req, res, next) => {
  const header = String(req.headers.authorization || '');
  const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  const secret = getJwtSecret();
  if (!secret) {
    return res.status(503).json({ success: false, message: 'User authentication is not configured' });
  }

  try {
    const user = jwt.verify(token, secret);
    if (typeof user.id !== 'string' || !/^[a-f\d]{24}$/i.test(user.id)) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session' });
    }
    req.user = user;
    next();
  } catch (_error) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session' });
  }
};

const optionalAuthenticateUser = (req, res, next) => {
  const header = String(req.headers.authorization || '');
  const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
  if (token) {
    const secret = getJwtSecret();
    if (!secret) {
      return res.status(503).json({ success: false, message: 'User authentication is not configured' });
    }
    try {
      const user = jwt.verify(token, secret);
      if (typeof user.id === 'string' && /^[a-f\d]{24}$/i.test(user.id)) req.user = user;
    } catch (_error) {
      // Guest checkout remains available when an old session has expired.
    }
  }
  next();
};

// Admin authentication middleware - checks for admin token in header
const adminAuth = (req, res, next) => {
  const adminToken = req.headers['x-admin-token'];
  const expectedToken = process.env.ADMIN_TOKEN;

  if (typeof adminToken !== 'string' || typeof expectedToken !== 'string' || expectedToken.length < 32) {
    return res.status(403).json({
      success: false,
      message: 'Admin access is not configured or the token is missing'
    });
  }

  const supplied = Buffer.from(adminToken);
  const expected = Buffer.from(expectedToken);
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
    return res.status(403).json({ success: false, message: 'Invalid admin token' });
  }

  next();
};

module.exports = { adminAuth, authenticateUser, optionalAuthenticateUser };
