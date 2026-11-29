import jwt from 'jsonwebtoken';

const JWT_SECRET = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiYWRtaW4iOnRydWUsImlhdCI6MTUxNjIzOTAyMn0.KMUFsIDTnFmyG3nMiGM6H9FNFUROf3wh7SmqJp-QV30';

const token = jwt.sign(
  { sub: 'user-123', userId: 'user-123', role: 'user' },
  JWT_SECRET,
  { expiresIn: '1h' }
);

console.log('Generated token:', token);

// Verify it back
const decoded = jwt.verify(token, JWT_SECRET);
console.log('Decoded:', JSON.stringify(decoded, null, 2));