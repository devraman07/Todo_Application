import { userRepository } from "./userRepository.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export const userService = {

  // Register
  async register(name, password) {

    // Check existing user
    const existingUser = await userRepository.findByName(name);

    if (existingUser) {
      throw new Error("User already exists");
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const user = await userRepository.create({
      name,
      passwordHash,
    });

    return user;
  },

  // Login
  async login(name, password) {

    const user = await userRepository.findByName(name);

    if (!user) {
      throw new Error("Invalid credentials");
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!isPasswordValid) {
      throw new Error("Invalid credentials");
    }

    // Generate JWT
    const token = jwt.sign(
      {
        userId: user.id,
        name: user.name,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      }
    );

    return {
      user,
      token,
    };
  },

  // Get profile
  async getUserById(id) {

    const user = await userRepository.findById(id);

    if (!user) {
      throw new Error("User not found");
    }

    return user;
  },

  // Get all users
  async getAllUsers() {
    return await userRepository.findAll();
  },

  // Update user
  async updateUser(id, data) {

    const user = await userRepository.update(id, data);

    if (!user) {
      throw new Error("User not found");
    }

    return user;
  },

  // Delete user
  async deleteUser(id) {

    const user = await userRepository.delete(id);

    if (!user) {
      throw new Error("User not found");
    }

    return user;
  },
};