import { AppError } from "../../errors/app-error.js";
import { listsRepository } from "../lists/lists.repository.js";


export const listService = {
  async getUserLists(userId, { status } = {}) {
    const lists = await listsRepository.findByUserId(userId, { status });

    const listsWithCounts = await Promise.all(
      lists.map(async list => {
        const counts = await listsRepository.getCounts(userId);
        return {
          ...list,
          openTaskCount: counts.openTasks,
          completedTaskCount: counts.completedTasks,
        };
      })
    );

    // Sort by position, then by name
    listsWithCounts.sort((a, b) => {
      if (a.position !== b.position) return a.position - b.position;
      return a.name.localeCompare(b.name);
    });

    return listsWithCounts;
  },

  async createList(userId, name) {
    // The DB unique constraint on (userId, name) will prevent duplicate names case-insensitively

    try {
      const list = await listsRepository.createList(userId, name);
      const counts = await listsRepository.getCounts(userId);
      return {
        ...list,
        openTaskCount: counts.openTasks,
        completedTaskCount: counts.completedTasks,
      };
    } catch (error) {
      if (error.code === '23505') { // unique violation
        throw new AppError(409, 'CONFLICT', 'A list with this name already exists.');
      }
      throw error;
    }
  },

  async renameList(userId, listId, newName) {
    // Check if list exists and belongs to user
    const allLists = await listsRepository.findByUserId(userId);
    const targetList = allLists.find(l => l.id === listId);

    if (!targetList) {
      throw new AppError(404, 'NOT_FOUND', 'List not found');
    }

    // Check if it's the Inbox
    if (targetList.isInbox) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot rename the Inbox list');
    }

    // Check for duplicate name (case-insensitive) via DB - will throw 23505 if conflict
    try {
      const nameExists = allLists.some(l => l.name.toLowerCase() === newName.toLowerCase() && l.id !== listId);

      if (nameExists) {
        throw new AppError(409, 'CONFLICT', 'A list with this name already exists.');
      }

      const [updated] = await listsRepository.renameList(userId, listId, newName);
      const counts = await listsRepository.getCounts(userId);
      return {
        ...updated,
        openTaskCount: counts.openTasks,
        completedTaskCount: counts.completedTasks,
      };
    } catch (error) {
      if (error.code === '23505') {
        throw new AppError(409, 'CONFLICT', 'A list with this name already exists.');
      }
      throw error;
    }
  },

  async setListPosition(userId, listId, position) {
    // Check if list exists and belongs to user
    const allLists = await listsRepository.findByUserId(userId);
    const targetList = allLists.find(l => l.id === listId);

    if (!targetList) {
      throw new AppError(404, 'NOT_FOUND', 'List not found');
    }

    // Check if it's the Inbox
    if (targetList.isInbox) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot change the Inbox list position');
    }

    await listsRepository.setPosition(userId, listId, position);

    return { success: true };
  },

  async deleteList(userId, listId) {
    // Check if list exists and belongs to user
    const allLists = await listsRepository.findByUserId(userId);
    const targetList = allLists.find(l => l.id === listId);

    if (!targetList) {
      throw new AppError(404, 'NOT_FOUND', 'List not found');
    }

    // Check if it's the Inbox
    if (targetList.isInbox) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot delete the Inbox list');
    }

    // Find the user's Inbox
    const inboxList = await listsRepository.findInbox(userId);
    if (!inboxList) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Inbox list not found for user');
    }

    // Use a transaction to move tasks and delete the list
    const { Pool } = require('pg');
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Move all tasks from this list to Inbox
      await client.query(
        `UPDATE tasks SET list_id = $1, version = version + 1, updated_at = now() WHERE list_id = $2`,
        [inboxList.id, listId]
      );

      // Delete the list
      const result = await client.query(
        'DELETE FROM lists WHERE id = $1 AND user_id = $2 RETURNING id',
        [listId, userId]
      );

      await client.query('COMMIT');

      if (result.rowCount === 0) {
        throw new AppError(404, 'NOT_FOUND', 'List not found');
      }

      return {
        deleted: true,
        movedTaskCount: result.rowCount > 0 ? result.rowCount : 0,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
      await pool.end();
    }
  },
};