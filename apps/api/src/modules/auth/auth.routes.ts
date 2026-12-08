import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../common/auth";
import { getMe, login } from "./auth.service";

export const authRouter = Router();

const loginSchema = z.object({
  phone: z.string().regex(/^\d{10}$/, "Phone must be 10 digits"),
  password: z.string().min(1),
});

authRouter.post("/auth/login", async (req, res) => {
  const { phone, password } = loginSchema.parse(req.body);
  res.json(await login(phone, password));
});

authRouter.get("/me", authenticate, async (req, res) => {
  res.json(await getMe(req.user!.id));
});