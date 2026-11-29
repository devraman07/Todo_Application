import express from "express";
import { listService } from "./listService.js";
import { listCreateSchema, listUpdateSchema, listIdParamSchema } from "./lists.schemas.js";
import { authMiddleware } from "../../middleware/auth.js";

const router = express.Router();

// Apply auth middleware to all routes
router.use(authMiddleware);

router.get("/", async (req, res) => {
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
});

router.post("/", async (req, res) => {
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
});

router.patch("/:listId", async (req, res) => {
  try {
    const parsed = listUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: parsed.error.errors[0].message } });
    }

    const { name, position } = parsed.data;
    const userId = req.user.userId;
    const listId = req.params.listId;

    // Check if it's the Inbox
    const [list] = await listService.findByUserId(userId);
    const targetList = list.find(l => l.id === listId);

    if (!targetList) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'List not found' } });
    }

    if (targetList.isInbox) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Cannot rename the Inbox list' } });
    }

    if (position !== undefined) {
      await listService.setListPosition(userId, listId, position);
      const updatedList = await listService.findByUserId(userId);
      const target = updatedList.find(l => l.id === listId);
      return res.status(200).json(target);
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
});

router.delete("/:listId", async (req, res) => {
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
});

export default router;