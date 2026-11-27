import { userService } from "./userService.js";

export const userController = {
  // Register
  async register(req, res) {
  console.log("================================");
  console.log("🚀 REGISTER CONTROLLER HIT");
  console.log("Method:", req.method);
  console.log("URL:", req.originalUrl);
  console.log("Request Body:", req.body);

  try {
    const { name, password } = req.body;

    console.log("STEP 1: Extracting request body");

    if (!name || !password) {
      console.log("❌ Validation failed: Missing name or password");

      return res.status(400).json({
        success: false,
        message: "Name and password are required",
      });
    }

    console.log("STEP 2: Input validation successful");
    console.log("Registering user:", name);

    console.log("STEP 3: Calling userService.register()");

    const user = await userService.register(
      name.trim(),
      password
    );

    console.log("STEP 4: User service completed successfully");
    console.log("Created User ID:", user.id);

    const { passwordHash, ...userWithoutPassword } = user;

    console.log("STEP 5: Sending successful response");
    console.log("================================");

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: userWithoutPassword,
    });

  } catch (error) {
    console.error("❌ REGISTER CONTROLLER ERROR");
    console.error("Error Message:", error.message);
    console.error("Error Cause:", error.cause);
    console.error("Error Code:", error.cause?.code);
    console.error("Stack:", error.stack);
    console.log("================================");

    return res.status(
      error.message === "User already exists" ? 409 : 500
    ).json({
      success: false,
      message: error.message,
    });
  }
},

  // Login
  async login(req, res) {
    try {
      const { name, password } = req.body;

      if (!name || !password) {
        return res.status(400).json({
          success: false,
          message: "Name and password are required",
        });
      }

      const { user, token } = await userService.login(name.trim(), password);

      const { passwordHash, ...userWithoutPassword } = user;

      return res.status(200).json({
        success: true,
        message: "Login successful",
        data: {
          user: userWithoutPassword,
          token,
        },
      });
    } catch (error) {
      console.error("Login error:", error);

      return res.status(401).json({
        success: false,
        message: error.message,
      });
    }
  },

  // Get profile
  async getProfile(req, res) {
    try {
      const user = await userService.getUserById(req.user.userId);

      const { passwordHash, ...userWithoutPassword } = user;

      return res.status(200).json({
        success: true,
        data: userWithoutPassword,
      });
    } catch (error) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }
  },

  // Get all users
  async getAllUsers(req, res) {
    try {
      const users = await userService.getAllUsers();

      const usersWithoutPassword = users.map(
        ({ passwordHash, ...user }) => user,
      );

      return res.status(200).json({
        success: true,
        data: usersWithoutPassword,
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  },

  // Delete user
  async deleteUser(req, res) {
    try {
      const user = await userService.deleteUser(Number(req.params.id));

      return res.status(200).json({
        success: true,
        message: "User deleted successfully",
      });
    } catch (error) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }
  },
};
