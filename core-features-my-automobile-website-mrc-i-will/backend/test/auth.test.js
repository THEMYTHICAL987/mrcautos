const assert = require('node:assert/strict');
const test = require('node:test');
const jwt = require('jsonwebtoken');
const { authenticateUser, optionalAuthenticateUser } = require('../middleware/auth');

const mockResponse = () => {
  const response = { statusCode: null, payload: null };
  response.status = code => {
    response.statusCode = code;
    return response;
  };
  response.json = payload => {
    response.payload = payload;
    return response;
  };
  return response;
};

test('rejects JWTs signed with the unsafe default secret when JWT_SECRET is unset', () => {
  const previousSecret = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;
  const response = mockResponse();
  let continued = false;

  try {
    const token = jwt.sign({ id: '507f1f77bcf86cd799439011' }, 'change-this-jwt-secret');
    authenticateUser(
      { headers: { authorization: `Bearer ${token}` } },
      response,
      () => { continued = true; }
    );
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }

  assert.equal(continued, false);
  assert.equal(response.statusCode, 503);
  assert.match(response.payload.message, /not configured/);
});

test('accepts case-insensitive bearer tokens signed with a configured secret', () => {
  const previousSecret = process.env.JWT_SECRET;
  const secret = 'test-jwt-secret-that-is-long-enough-123456';
  process.env.JWT_SECRET = secret;
  const response = mockResponse();
  const request = { headers: {} };
  let authorizedUser;

  try {
    const token = jwt.sign({ id: '507f1f77bcf86cd799439011' }, secret);
    request.headers.authorization = `bEaReR ${token}`;
    authenticateUser(request, response, () => { authorizedUser = request.user; });
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }

  assert.equal(authorizedUser.id, '507f1f77bcf86cd799439011');
});

test('optional auth treats expired sessions as guests but rejects missing configuration', () => {
  const previousSecret = process.env.JWT_SECRET;
  const secret = 'test-jwt-secret-that-is-long-enough-123456';
  process.env.JWT_SECRET = secret;
  let continued = false;

  try {
    optionalAuthenticateUser(
      { headers: { authorization: 'Bearer expired-or-invalid' } },
      mockResponse(),
      () => { continued = true; }
    );
    assert.equal(continued, true);

    delete process.env.JWT_SECRET;
    const response = mockResponse();
    continued = false;
    optionalAuthenticateUser(
      { headers: { authorization: 'Bearer some-token' } },
      response,
      () => { continued = true; }
    );
    assert.equal(continued, false);
    assert.equal(response.statusCode, 503);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
