import { AppError } from "../../errors/appError.js";
import { listService } from "./listService.js";
import { listCreateSchema, listUpdateSchema, listIdParamSchema } from "./lists.schemas.js";


export const listsController = {
  async getUserLists(req, res) {
    try {
      const userId = req.user.userId;
      const { status } = req.query;
      const lists = await listService.getUserLists(userId, { status });
      res.status(200).json(lists);
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: { code: error.code, message: error.message } });
      } else {
        res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: error.message } });
      }
    }
  },

  async createList(req, res) {
    try {
      const parsed = listCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: parsed.error.errors[0].message } });
      }

      const { name } = parsed.data;
      const userId = req.user.userId;
      const list = await listService.createList(userId, name);
      res.status(201).json(list);
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: { code: error.code, message: error.message } });
      } else {
        res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: error.message } });
      }
    }
  },

  async renameList(req, res) {
    try {
      const parsed = listUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: parsed.error.errors[0].message } });
      }

      const { name, position } = parsed.data;
      const userId = req.user.userId;
      const listId = req.params.listId;

      // Check if list exists and belongs to user
      const allLists = await listService.getUserLists(userId);
      const targetList = allLists.find(l => l.id === listId);

      if (!targetList) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'List not found' } });
      }

      // Check if it's the Inbox
      if (targetList.isInbox) {
        return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Cannot rename the Inbox list' } });
      }

      if (position !== undefined) {
        await listService.setListPosition(userId, listId, position);
        const updatedList = (await listService.getUserLists(userId)).find(l => l.id === listId);
        return res.status(200).json(updatedList);
      }

      const updatedList = await listService.renameList(userId, listId, name);
      res.status(200).json(updatedList);
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: { code: error.code, message: error.message } });
      } else {
        res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: error.message } });
      }
    }
  },

  async deleteList(req, res) {
    try {
      const userId = req.user.userId;
      const listId = req.params.listId;

      const result = await listService.deleteList(userId, listId);
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ error: { code: error.code, message: error.message } });
      } else {
        res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: error.message } });
      }
    }
  },
};