export {};

declare global {
  namespace Express {
    interface Request {
      user?: { id: number; role: "MEMBER" | "HEAD"; centerId: number };
    }
  }
}