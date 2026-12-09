import { accountService } from "./accountService.js";
import { buildErrorBody } from "../../errors/response.js";
import { CODES } from "../../errors/codes.js";

export const accountController = {
  // GET /v1/account/export
  async export(req, res, next) {
    try {
      const userId = req.user.userId;
      const exportData = await accountService.exportUserData(userId);

      // Set headers for file download
      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="todo-export-${new Date().toISOString().split("T")[0]}.json"`
      );

      return res.status(200).json(exportData);
    } catch (error) {
      next(error);
    }
  },

  // DELETE /v1/account (schedule deletion)
  async delete(req, res, next) {
    try {
      const userId = req.user.userId;
      const { password, confirmation } = req.body;

      // Validate confirmation
      if (confirmation !== "DELETE") {
        return res.status(400).json(
          buildErrorBody({
            statusCode: 400,
            code: CODES.VALIDATION_FAILED,
            message: "Confirmation must be exactly 'DELETE'.",
            requestId: req.requestId,
            details: [{ field: "confirmation" }],
          })
        );
      }

      const result = await accountService.scheduleDeletion(userId, password);

      return res.status(202).json(result);
    } catch (error) {
      next(error);
    }
  },

  // POST /v1/account/cancel-deletion
  async cancelDeletion(req, res, next) {
    try {
      const userId = req.user.userId;
      await accountService.cancelDeletion(userId);

      return res.status(204).send();
    } catch (error) {
      next(error);
    }
  },
};