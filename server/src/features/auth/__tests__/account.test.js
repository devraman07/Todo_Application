import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../../server.js';

vi.mock('../../../features/auth/accountService.js', () => ({
  accountService: {
    exportUserData: vi.fn(),
    scheduleDeletion: vi.fn(),
    cancelDeletion: vi.fn(),
  },
}));

vi.mock('../../../features/users/userService.js', () => ({
  userService: {
    getUserById: vi.fn(),
  },
}));

import { accountService } from '../../../features/auth/accountService.js';
import { userService } from '../../../features/users/userService.js';

describe('Account routes', () => {
  const mockUser = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    email: 'test@example.com',
    displayName: 'Test User',
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };

  const validToken = jwt.sign(
    { sub: mockUser.id, email: mockUser.email },
    'test-secret-key-for-testing-only',
    { expiresIn: '15m' }
  );

  beforeEach(() => {
    vi.clearAllMocks();
    userService.getUserById.mockResolvedValue(mockUser);
  });

  describe('GET /v1/account/export', () => {
    it('should export user data successfully', async () => {
      const mockTasks = [
        {
          id: 'task-1',
          title: 'Task 1',
          notes: 'Notes 1',
          priority: 3,
          category: 'personal',
          dueAt: new Date().toISOString(),
          completedAt: null,
          createdAt: new Date().toISOString(),
          version: 1,
          userId: mockUser.id,
        },
      ];

      accountService.exportUserData.mockResolvedValue({
        user: mockUser,
        tasks: mockTasks,
      });

      const response = await request(app)
        .get('/v1/account/export')
        .set('Authorization', `Bearer ${validToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user');
      expect(response.body).toHaveProperty('tasks');
      expect(response.body.user).toHaveProperty('id', mockUser.id);
      expect(response.body.tasks).toHaveLength(1);
    });

    it('should return 401 without token', async () => {
      const response = await request(app)
        .get('/v1/account/export')
        .expect(401);

      expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
    });

    it('should set content-disposition header for download', async () => {
      accountService.exportUserData.mockResolvedValue({
        user: mockUser,
        tasks: [],
      });

      const response = await request(app)
        .get('/v1/account/export')
        .set('Authorization', `Bearer ${validToken}`)
        .expect(200);

      expect(response.headers['content-disposition']).toContain('attachment');
      expect(response.headers['content-disposition']).toContain('todo-export-');
    });
  });

  describe('DELETE /v1/account', () => {
    it('should schedule account deletion with valid password and confirmation', async () => {
      accountService.scheduleDeletion.mockResolvedValue({
        message: 'Account scheduled for deletion',
        deletedAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      });

      const response = await request(app)
        .delete('/v1/account')
        .set('Authorization', `Bearer ${validToken}`)
        .send({
          password: 'StrongPassword123!',
          confirmation: 'DELETE',
        })
        .expect(202);

      expect(response.body).toHaveProperty('message', 'Account scheduled for deletion');
      expect(response.body).toHaveProperty('deletedAt');
    });

    it('should return 400 when confirmation is not exactly DELETE', async () => {
      const response = await request(app)
        .delete('/v1/account')
        .set('Authorization', `Bearer ${validToken}`)
        .send({
          password: 'StrongPassword123!',
          confirmation: 'delete', // lowercase
        })
        .expect(400);

      expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
      expect(response.body.error.message).toBe("Confirmation must be exactly 'DELETE'.");
    });

    it('should return 400 when confirmation is missing', async () => {
      const response = await request(app)
        .delete('/v1/account')
        .set('Authorization', `Bearer ${validToken}`)
        .send({
          password: 'StrongPassword123!',
        })
        .expect(400);

      expect(response.body.error).toHaveProperty('code', 'VALIDATION_FAILED');
      expect(response.body.error.message).toBe("Confirmation must be exactly 'DELETE'.");
    });

    it('should return 401 without token', async () => {
      const response = await request(app)
        .delete('/v1/account')
        .send({
          password: 'StrongPassword123!',
          confirmation: 'DELETE',
        })
        .expect(401);

      expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
    });
  });

  describe('POST /v1/account/cancel-deletion', () => {
    it('should cancel account deletion successfully', async () => {
      accountService.cancelDeletion.mockResolvedValue(undefined);

      const response = await request(app)
        .post('/v1/account/cancel-deletion')
        .set('Authorization', `Bearer ${validToken}`)
        .expect(204);

      expect(response.status).toBe(204);
      expect(accountService.cancelDeletion).toHaveBeenCalledWith(mockUser.id);
    });

    it('should return 401 without token', async () => {
      const response = await request(app)
        .post('/v1/account/cancel-deletion')
        .expect(401);

      expect(response.body.error).toHaveProperty('code', 'UNAUTHENTICATED');
    });
  });
});