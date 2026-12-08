import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { ZodError } from "zod";
import { prisma } from "./lib/prisma";
import { AppError } from "./common/error";
import { authRouter } from "./modules/auth/auth.routes";
import { distributionsRouter } from "./modules/distributions/distributions.routes";

export const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: "ok" });
});

app.use(authRouter);
app.use(distributionsRouter);

app.use((_req, res) => {
  res.status(404).json({ code: "NOT_FOUND", message: "Route not found" });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ code: err.code, message: err.message, details: err.details });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ code: "VALIDATION_ERROR", message: "Invalid input", details: err.issues });
    return;
  }

    if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    err.type === "entity.parse.failed"
  ) {
    res.status(400).json({ code: "INVALID_JSON", message: "Request body is not valid JSON" });
    return;
  }
  console.error(err);
  res.status(500).json({ code: "INTERNAL_ERROR", message: "Something went wrong" });
});