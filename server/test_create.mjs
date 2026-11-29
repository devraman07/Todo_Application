import { createClient } from '@neondatabase/serverless';
import jwt from 'jsonwebtoken';

const db = createClient({
  connectionString: 'postgresql://neondb_owner:npg_IbH53tpkiNfr@ep-noisy-dust-be3y9dpb-pooler.c-9.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require'
});

const JWT_SECRET = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiYWRtaW4iOnRydWUsImlhdCI6MTUxNjIzOTAyMn0.KMUFsIDTnFmyG3nMiGM6H9FNFUROf3wh7SmqJp-QV30';

// Create a task with a valid token
const token = jwt.sign(
  { sub: 'user-123', userId: 'user-123', role: 'user' },
  JWT_SECRET,
  { expiresIn: '1h' }
);

async function testCreateTodo() {
  const response = await fetch('http://localhost:3000/v1/tasks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      title: 'Buy groceries',
      notes: 'Milk, eggs, bread',
      priority: 1,
      dueDate: '2026-11-28'
    })
  });

  const data = await response.json();
  console.log('Status:', response.status);
  console.log('Response:', JSON.stringify(data, null, 2));

  if (response.status === 201) {
    console.log('\n--- Verification ---');
    console.log('listId should be set (Inbox default):', data.data.listId);
    console.log('userId should be set:', data.data.userId);
    console.log('title:', data.data.title);
    console.log('version:', data.data.version);
    console.log('dueDate:', data.data.dueDate);
  }
}

testCreateTodo().catch(console.error);