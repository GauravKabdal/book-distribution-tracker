import { Router } from "express";
import { authenticate } from "../../common/auth";
import {
  createSchema,
  idParamSchema,
  listQuerySchema,
} from "./distributions.schema";
import {
  createDistribution,
  deleteDistribution,
  getDistribution,
  listDistributions,
} from "./distributions.service";

export const distributionsRouter = Router();

distributionsRouter.use("/distributions", authenticate);

distributionsRouter.post("/distributions", async (req, res) => {
  const input = createSchema.parse(req.body);
  res.status(201).json(await createDistribution(req.user!, input));
});

distributionsRouter.get("/distributions", async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  res.json(await listDistributions(req.user!, query));
});

distributionsRouter.get("/distributions/:id", async (req, res) => {
  const id = idParamSchema.parse(req.params.id);
  res.json(await getDistribution(req.user!, id));
});

distributionsRouter.delete("/distributions/:id", async (req, res) => {
  const id = idParamSchema.parse(req.params.id);
  await deleteDistribution(req.user!, id);
  res.status(204).end();
});