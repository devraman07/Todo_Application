import swaggerUi from 'swagger-ui-express';
import fs from 'fs';
import path from 'path';

// OpenAPI specification for the Todo API
const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'Todo Application API',
    description: 'A full-stack Todo application with authentication, task management, and caching',
    version: '1.0.0',
    contact: {
      name: 'Raman Patra',
    },
  },
  servers: [
    {
      url: 'http://localhost:3000',
      description: 'Development server',
    },
    {
      url: 'https://api.todo-app.com',
      description: 'Production server',
    },
  ],
  components: {
    schemas: {
      // Task/Todo schema
      Task: {
        type: 'object',
        required: ['id', 'title', 'userId', 'createdAt'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Unique identifier for the task',
          },
          title: {
            type: 'string',
            description: 'Title of the task',
          },
          notes: {
            type: 'string',
            description: 'Optional notes for the task',
          },
          priority: {
            type: 'integer',
            description: 'Priority level (1-5, where 1 is lowest and 5 is highest)',
            minimum: 1,
            maximum: 5,
          },
          category: {
            type: 'string',
            description: 'Optional category for the task',
          },
          dueAt: {
            type: 'string',
            format: 'date-time',
            description: 'Due date and time for the task',
          },
          completedAt: {
            type: 'string',
            format: 'date-time',
            description: 'Timestamp when the task was completed',
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
            description: 'Timestamp when the task was created',
          },
          version: {
            type: 'integer',
            description: 'Optimistic locking version number',
          },
          userId: {
            type: 'string',
            format: 'uuid',
            description: 'Identifier of the user who owns this task',
          },
        },
        example: {
          id: '123e4567-e89b-12d3-a456-426614174000',
          title: 'Buy groceries',
          notes: 'Get milk, eggs, and bread',
          priority: 3,
          category: 'personal',
          dueAt: '2025-01-15T23:59:59.000Z',
          userId: '123e4567-e89b-12d3-a456-426614174000',
          createdAt: '2025-01-01T12:00:00.000Z',
          version: 1,
        },
      },

      // Error response schema
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: {
                type: 'string',
                description: 'Error code',
              },
              message: {
                type: 'string',
                description: 'Error message',
              },
              requestId: {
                type: 'string',
                description: 'Request ID for tracing',
              },
            },
            required: ['code', 'message'],
          },
          status: {
            type: 'string',
            description: 'HTTP status message',
          },
        },
        required: ['error', 'status'],
      },

      // Pagination metadata
      PaginationMeta: {
        type: 'object',
        properties: {
          limit: {
            type: 'integer',
            description: 'Number of items per page',
          },
          hasMore: {
            type: 'boolean',
            description: 'Whether there are more items available',
          },
          nextCursor: {
            type: 'string',
            format: 'uuid',
            description: 'Cursor for the next page of results',
          },
        },
      },

      // API Key schema (for auth)
      APIKey: {
        type: 'object',
        required: ['key'],
        properties: {
          key: {
            type: 'string',
            description: 'API key for authentication',
          },
        },
      },

      // User schema
      User: {
        type: 'object',
        required: ['id', 'email', 'createdAt'],
        properties: {
          id: {
            type: 'string',
            format: 'uuid',
            description: 'Unique identifier for the user',
          },
          email: {
            type: 'string',
            format: 'email',
            description: 'User email address',
          },
          createdAt: {
            type: 'string',
            format: 'date-time',
            description: 'Timestamp when the user was created',
          },
        },
        example: {
          id: '123e4567-e89b-12d3-a456-426614174000',
          email: 'user@example.com',
          createdAt: '2025-01-01T12:00:00.000Z',
        },
      },

      // Login/Register response with tokens
      AuthResponse: {
        type: 'object',
        required: ['accessToken', 'user'],
        properties: {
          accessToken: {
            type: 'string',
            description: 'JWT access token for Authorization header',
          },
          refreshToken: {
            type: 'string',
            description: 'Refresh token (typically set in httpOnly cookie, not returned in body)',
          },
          user: {
            $ref: '#/components/schemas/User',
          },
        },
        example: {
          accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
          refreshToken: 'dGhpcyBpcyBhIHJlZnJlc2ggdG9rZW4...',
          user: {
            id: '123e4567-e89b-12d3-a456-426614174000',
            email: 'user@example.com',
            createdAt: '2025-01-01T12:00:00.000Z',
          },
        },
      },

      // Idempotency key schema (for POST /v1/tasks)
      IdempotencyKey: {
        type: 'string',
        description: 'Optional idempotency key to prevent duplicate task creation. Must be unique per request. Max 255 characters.',
        example: '550e8400-e29b-41d4-a716-446655440000',
      },
    },
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/': {
      get: {
        summary: 'Health check',
        description: 'Root endpoint return "Todo API Running"',
        operationId: 'root',
        responses: {
          '200': {
            description : 'Todo API is running',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      example: 'Todo API Running',
                    },
                  },
                },
              },
            },
          },
        },
      },
    },

    '/health/live': {
      get: {
        summary: 'Liveness probe',
        description: 'Kubernetes/liveness probe endpoint',
        operationId: 'live',
        responses: {
          '200': {
            description: 'Service is live',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      example: 'ok',
                    },
                  },
                },
              },
            },
          },
        },
      },
    },

    '/health/ready': {
      get: {
        summary: 'Readiness probe',
        description: 'Kubernetes/readiness probe endpoint',
        operationId: 'ready',
        responses: {
          '200': {
            description: 'Service is ready',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      example: 'ok',
                    },
                    database: {
                      type: 'string',
                      example: 'ok',
                    },
                  },
                },
              },
            },
          },
          '503': {
            description: 'Service is not ready',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      type: 'string',
                      example: 'unavailable',
                    },
                    database: {
                      type: 'string',
                      example: 'unreachable',
                    },
                  },
                },
              },
            },
          },
        },
      },
    },

    '/v1/auth/register': {
      post: {
        summary: 'Register new user',
        description: 'Create a new user account',
        operationId: 'register',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: {
                    type: 'string',
                    format: 'email',
                    description: 'User email address',
                  },
                  password: {
                    type: 'string',
                    format: 'password',
                    description: 'User password',
                    minLength: 8,
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'User registered successfully',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/AuthResponse',
                },
              },
            },
          },
          '400': {
            description: 'Validation error',
            $ref: '#/components/schemas/ErrorResponse',
          },
          '409': {
            description: 'Email already exists',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },
    '/v1/auth/login': {
      post: {
        summary: 'User login',
        description: 'Authenticate user and return access/refresh tokens. The refresh token is set in an httpOnly cookie.',
        operationId: 'login',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: {
                    type: 'string',
                    format: 'email',
                    description: 'User email address',
                  },
                  password: {
                    type: 'string',
                    format: 'password',
                    description: 'User password',
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Login successful',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/AuthResponse',
                },
              },
            },
            headers: {
              'Set-Cookie': {
                description: 'HttpOnly refresh token cookie',
                schema: {
                  type: 'string',
                  example: 'refreshToken=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...; HttpOnly; Secure; SameSite=Strict; Path=/v1/auth/refresh',
                },
              },
            },
          },
          '400': {
            description: 'Invalid credentials',
            $ref: '#/components/schemas/ErrorResponse',
          },
          '401': {
            description: 'Unauthorized',
            $ref: '#/components/schemas/ErrorResponse',
          },
          '429': {
            description: 'Too many failed attempts',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },
    '/v1/auth/refresh': {
      post: {
        summary: 'Refresh access token',
        description: 'Get new access token using refresh token from httpOnly cookie',
        operationId: 'refreshToken',
        responses: {
          '200': {
            description: 'Token refreshed successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    accessToken: {
                      type: 'string',
                      description: 'New JWT access token',
                    },
                  },
                },
              },
            },
            headers: {
              'Set-Cookie': {
                description: 'Updated httpOnly refresh token cookie (if rotated)',
                schema: {
                  type: 'string',
                  example: 'refreshToken=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...; HttpOnly; Secure; SameSite=Strict; Path=/v1/auth/refresh',
                },
              },
            },
          },
          '401': {
            description: 'Invalid or expired refresh token',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },
    '/v1/auth/logout': {
      post: {
        summary: 'User logout',
        description: 'Invalidate refresh token and clear cookie',
        operationId: 'logout',
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          '200': {
            description: 'Logged out successfully',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    message: {
                      type: 'string',
                      example: 'Logged out successfully',
                    },
                  },
                },
              },
            },
            headers: {
              'Set-Cookie': {
                description: 'Cleared refresh token cookie',
                schema: {
                  type: 'string',
                  example: 'refreshToken=; HttpOnly; Secure; SameSite=Strict; Path=/v1/auth/refresh; Max-Age=0',
                },
              },
            },
          },
        },
      },
    },
    '/v1/auth/me': {
      get: {
        summary: 'Get current user',
        description: 'Get the authenticated user profile',
        operationId: 'getCurrentUser',
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          '200': {
            description: 'Current user profile',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/User',
                },
              },
            },
          },
          '401': {
            description: 'Unauthorized',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },
    '/v1/account/export': {
      get: {
        summary: 'Export user data',
        description: 'Export all user data including tasks',
        operationId: 'exportData',
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          '200': {
            description: 'User data export',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    user: {
                      $ref: '#/components/schemas/User',
                    },
                    tasks: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/Task',
                      },
                    },
                  },
                },
              },
            },
          },
          '401': {
            description: 'Unauthorized',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },
    '/v1/account': {
      delete: {
        summary: 'Schedule account deletion',
        description: 'Schedule the authenticated user account for deletion',
        operationId: 'scheduleAccountDeletion',
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          '200': {
            description: 'Account scheduled for deletion',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    message: {
                      type: 'string',
                      example: 'Account scheduled for deletion',
                    },
                    deletedAt: {
                      type: 'string',
                      format: 'date-time',
                    },
                  },
                },
              },
            },
          },
          '401': {
            description: 'Unauthorized',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },
    '/v1/account/cancel-deletion': {
      post: {
        summary: 'Cancel account deletion',
        description: 'Cancel a previously scheduled account deletion',
        operationId: 'cancelAccountDeletion',
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          '200': {
            description: 'Account deletion cancelled',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    message: {
                      type: 'string',
                      example: 'Account deletion cancelled',
                    },
                  },
                },
              },
            },
          },
          '401': {
            description: 'Unauthorized',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },
    '/v1/tasks': {
      post: {
        summary: 'Create todo',
        description: 'Create a new todo task for the authenticated user. Supports idempotency key to prevent duplicate creation.',
        operationId: 'createTodo',
        security: [
          {
            bearerAuth: [],
          },
        ],
        parameters: [
          {
            name: 'Idempotency-Key',
            in: 'header',
            description: 'Optional idempotency key to prevent duplicate task creation. Must be unique per request. Max 255 characters.',
            required: false,
            schema: {
              $ref: '#/components/schemas/IdempotencyKey',
            },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title'],
                properties: {
                  title: {
                    type: 'string',
                    description: 'Title of the task',
                  },
                  notes: {
                    type: 'string',
                    description: 'Optional notes for the task',
                  },
                  priority: {
                    type: 'integer',
                    description: 'Priority level (1-5, where 1 is lowest and 5 is highest)',
                    minimum: 1,
                    maximum: 5,
                  },
                  category: {
                    type: 'string',
                    description: 'Optional category for the task',
                  },
                  dueAt: {
                    type: 'string',
                    format: 'date-time',
                    description: 'Due date and time for the task',
                  },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Task created successfully',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Task',
                },
              },
            },
          },
          '400': {
            description: 'Validation error',
            $ref: '#/components/schemas/ErrorResponse',
          },
          '401': {
            description: 'Unauthorized',
            $ref: '#/components/schemas/ErrorResponse',
          },
          '409': {
            description: 'Duplicate idempotency key - task already created',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
      get: {
        summary: 'Get user todos',
        description: 'Retrieve a paginated list of todos for the authenticated user',
        operationId: 'getUserTodos',
        parameters: [
          {
            name: 'status',
            in: 'query',
            description: 'Filter by status (open, completed, all)',
            schema: {
              type: 'string',
              enum: ['open', 'completed', 'all'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'due',
            in: 'query',
            description: 'Filter by due date (today, overdue, upcoming, none)',
            schema: {
              type: 'string',
              enum: ['today', 'overdue', 'upcoming', 'none'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'q',
            in: 'query',
            description: 'Search query for task title',
            schema: {
              type: 'string',
            },
          },
          {
            name: 'sort',
            in: 'query',
            description: 'Sort field (dueAt, priority, createdAt)',
            schema: {
              type: 'string',
              enum: ['dueAt', 'priority', 'createdAt'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'order',
            in: 'query',
            description: 'Sort order (asc, desc)',
            schema: {
              type: 'string',
              enum: ['asc', 'desc'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Number of items per page',
            schema: {
              type: 'integer',
            },
          },
          {
            name: 'cursor',
            in: 'query',
            description: 'Cursor for pagination (opaque cursor, decode as needed)',
            schema: {
              type: 'string',
            },
          },
          {
            name: 'category',
            in: 'query',
            description: 'Filter by category',
            schema: {
              type: 'string',
            },
          },
        ],
        responses: {
          '200': {
            description: 'List of todos',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/Task',
                      },
                    },
                    page: {
                      $ref: '#/components/schemas/PaginationMeta',
                    },
                  },
                  required: ['data', 'page'],
                },
              },
            },
          },
        },
      },
    },

    '/v1/tasks/due': {
      get: {
        summary: 'Get due tasks',
        description: 'Retrieve todos due on or before a specific date',
        operationId: 'getDueTasks',
        parameters: [
          {
            name: 'date',
            in: 'query',
            description: 'Date to check due tasks against (ISO format YYYY-MM-DD)',
            required: true,
            schema: {
              type: 'string',
              format: 'date',
            },
          },
          {
            name: 'q',
            in: 'query',
            description: 'Search query for task title',
            schema: {
              type: 'string',
            },
          },
          {
            name: 'sort',
            in: 'query',
            description: 'Sort field (dueAt, priority, createdAt)',
            schema: {
              type: 'string',
              enum: ['dueAt', 'priority', 'createdAt'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'order',
            in: 'query',
            description: 'Sort order (asc, desc)',
            schema: {
              type: 'string',
              enum: ['asc', 'desc'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Number of items per page',
            schema: {
              type: 'integer',
            },
          },
          {
            name: 'cursor',
            in: 'query',
            description: 'Cursor for pagination',
            schema: {
              type: 'string',
            },
          },
          {
            name: 'category',
            in: 'query',
            description: 'Filter by category',
            schema: {
              type: 'string',
            },
          },
        ],
        responses: {
          '200': {
            description: 'List of due tasks',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/Task',
                      },
                    },
                    page: {
                      $ref: '#/components/schemas/PaginationMeta',
                    },
                  },
                  required: ['data', 'page'],
                },
              },
            },
          },
          '400': {
            description: 'Date parameter is required',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },

    '/v1/tasks/upcoming': {
      get: {
        summary: 'Get upcoming tasks',
        description: 'Retrieve todos due after a specific date',
        operationId: 'getUpcomingTasks',
        parameters: [
          {
            name: 'date',
            in: 'query',
            description: 'Date to check upcoming tasks after (ISO format YYYY-MM-DD)',
            required: true,
            schema: {
              type: 'string',
              format: 'date',
            },
          },
          {
            name: 'q',
            in: 'query',
            description: 'Search query for task title',
            schema: {
              type: 'string',
            },
          },
          {
            name: 'sort',
            in: 'query',
            description: 'Sort field (dueAt, priority, createdAt)',
            schema: {
              type: 'string',
              enum: ['dueAt', 'priority', 'createdAt'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'order',
            in: 'query',
            description: 'Sort order (asc, desc)',
            schema: {
              type: 'string',
              enum: ['asc', 'desc'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Number of items per page',
            schema: {
              type: 'integer',
            },
          },
          {
            name: 'cursor',
            in: 'query',
            description: 'Cursor for pagination',
            schema: {
              type: 'string',
            },
          },
          {
            name: 'category',
            in: 'query',
            description: 'Filter by category',
            schema: {
              type: 'string',
            },
          },
        ],
        responses: {
          '200': {
            description: 'List of upcoming tasks',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/Task',
                      },
                    },
                    page: {
                      $ref: '#/components/schemas/PaginationMeta',
                    },
                  },
                  required: ['data', 'page'],
                },
              },
            },
          },
          '400': {
            description: 'Date parameter is required',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },

    '/v1/tasks/completed': {
      get: {
        summary: 'Get completed tasks',
        description: 'Retrieve completed todos for the authenticated user',
        operationId: 'getCompletedTasks',
        parameters: [
          {
            name: 'q',
            in: 'query',
            description: 'Search query for task title',
            schema: {
              type: 'string',
            },
          },
          {
            name: 'sort',
            in: 'query',
            description: 'Sort field (dueAt, priority, createdAt)',
            schema: {
              type: 'string',
              enum: ['dueAt', 'priority', 'createdAt'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'order',
            in: 'query',
            description: 'Sort order (asc, desc)',
            schema: {
              type: 'string',
              enum: ['asc', 'desc'],
            },
            style: 'deepExplode',
            explode: false,
          },
          {
            name: 'limit',
            in: 'query',
            description: 'Number of items per page',
            schema: {
              type: 'integer',
            },
          },
          {
            name: 'cursor',
            in: 'query',
            description: 'Cursor for pagination',
            schema: {
              type: 'string',
            },
          },
          {
            name: 'category',
            in: 'query',
            description: 'Filter by category',
            schema: {
              type: 'string',
            },
          },
        ],
        responses: {
          '200': {
            description: 'List of completed tasks',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'array',
                      items: {
                        $ref: '#/components/schemas/Task',
                      },
                    },
                    page: {
                      $ref: '#/components/schemas/PaginationMeta',
                    },
                  },
                  required: ['data', 'page'],
                },
              },
            },
          },
        },
      },
    },

    '/v1/tasks/{id}': {
      parameters: [
        {
          name: 'id',
          in: 'path',
          description: 'Todo ID',
          required: true,
          schema: {
            type: 'string',
            format: 'uuid',
          },
        },
      ],
      get: {
        summary: 'Get todo by ID',
        description: 'Retrieve a specific todo by its ID',
        operationId: 'getTodoById',
        responses: {
          '200': {
            description: 'The requested todo',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Task',
                },
              },
            },
          },
          '404': {
            description: 'Todo not found',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
      patch: {
        summary: 'Update todo',
        description: 'Update a todo with new values',
        operationId: 'updateTodo',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  title: {
                    type: 'string',
                    description: 'Title of the task',
                  },
                  notes: {
                    type: 'string',
                    description: 'Notes for the task',
                  },
                  priority: {
                    type: 'integer',
                    description: 'Priority level (1-5)',
                    minimum: 1,
                    maximum: 5,
                  },
                  dueAt: {
                    type: 'string',
                    format: 'date-time',
                    description: 'Due date and time',
                  },
                  category: {
                    type: 'string',
                    description: 'Category for the task',
                  },
                  version: {
                    type: 'integer',
                    description: 'Current version for optimistic locking',
                  },
                },
                required: ['title'],
                additionalProperties: false,
              },
            },
          },
          responses: {
            '200': {
              description: 'Updated todo',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/Task',
                  },
                },
              },
            },
            '400': {
              description: 'At least one field to update is required',
              $ref: '#/components/schemas/ErrorResponse',
            },
            '404': {
              description: 'Todo not found',
              $ref: '#/components/schemas/ErrorResponse',
            },
            '409': {
              description: 'Concurrent update detected',
              $ref: '#/components/schemas/ErrorResponse',
            },
          },
        },
      },
    },

    '/v1/tasks/{id}/complete': {
      parameters: [
        {
          name: 'id',
          in: 'path',
          description: 'Todo ID',
          required: true,
          schema: {
            type: 'string',
            format: 'uuid',
          },
        },
      ],
      post: {
        summary: 'Complete todo',
        description: 'Mark a todo as completed',
        operationId: 'completeTodo',
        responses: {
          '200': {
            description: 'Completed todo',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Task',
                },
              },
            },
          },
        },
      },
    },

    '/v1/tasks/{id}/reopen': {
      parameters: [
        {
          name: 'id',
          in: 'path',
          description: 'Todo ID',
          required: true,
          schema: {
            type: 'string',
            format: 'uuid',
          },
        },
      ],
      post: {
        summary: 'Reopen todo',
        description: 'Reopen a previously completed todo',
        operationId: 'reopenTodo',
        responses: {
          '200': {
            description: 'Reopened todo',
            content: {
              'application/json': {
                schema: {
                  $ref: '#/components/schemas/Task',
                },
              },
            },
          },
        },
      },
    },

    '/v1/tasks/{id}': {
      delete: {
        summary: 'Delete todo',
        description: 'Delete a todo by ID',
        operationId: 'deleteTodo',
        parameters: [
          {
            name: 'id',
            in: 'path',
            description: 'Todo ID',
            required: true,
            schema: {
              type: 'string',
              format: 'uuid',
            },
          },
        ],
        responses: {
          '204': {
            description: 'Todo deleted successfully',
          },
          '404': {
            description: 'Todo not found',
            $ref: '#/components/schemas/ErrorResponse',
          },
        },
      },
    },
  },
  security: [
    {
      bearerAuth: [],
    },
  ],
};

/**
 * Serve Swagger UI documentation
 * @param {import('express').Application} app - Express application instance
 */
export const setupSwagger = (app) => {
  // Serve Swagger UI at /api-docs
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

  // Serve OpenAPI JSON at /api-docs.json
  app.get('/api-docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerDocument);
  });

  console.log('Swagger documentation available at /api-docs');
};

export default setupSwagger;