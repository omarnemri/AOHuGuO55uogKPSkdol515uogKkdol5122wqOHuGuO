import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import session from "express-session";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { startScheduler } from "./lib/scheduler";

const app: Express = express();

/* ─── TRUST PROXY (Replit / production reverse proxy) ─── */
app.set("trust proxy", 1);

/* ─── SECURITY HEADERS ─── */
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  next();
});

/* ─── BAN CHECK MIDDLEWARE ─── */
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const BAN_EXEMPT = new Set(["/api/auth/login", "/api/auth/register", "/api/auth/logout", "/api/auth/me"]);

app.use("/api", async (req: Request, res: Response, next: NextFunction) => {
  const session = (req as any).session as any;
  const userId = session?.userId;
  if (!userId || BAN_EXEMPT.has(req.path)) return next();
  try {
    const [user] = await db
      .select({ bannedAt: usersTable.bannedAt })
      .from(usersTable)
      .where(eq(usersTable.id, userId));
    if (user?.bannedAt) {
      res.status(403).json({ error: "Account suspended. Contact support." });
      return;
    }
  } catch {}
  next();
});

/* ─── IN-MEMORY RATE LIMITER ─── */
const rateLimitMap = new Map<string, { count: number; reset: number }>();

function rateLimit(max: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ?? req.socket.remoteAddress ?? "unknown";
    const now = Date.now();
    const entry = rateLimitMap.get(ip);

    if (!entry || now > entry.reset) {
      rateLimitMap.set(ip, { count: 1, reset: now + windowMs });
      return next();
    }

    if (entry.count >= max) {
      res.status(429).json({ error: "Too many requests, please slow down." });
      return;
    }

    entry.count++;
    next();
  };
}

/* ─── INPUT SANITIZER ─── */
function sanitizeInput(obj: unknown, depth = 0): unknown {
  if (depth > 10) return obj;
  if (typeof obj === "string") {
    return obj
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
      .replace(/javascript:/gi, "")
      .replace(/on\w+\s*=/gi, "")
      .replace(/--/g, "")
      .slice(0, 50000);
  }
  if (Array.isArray(obj)) return obj.slice(0, 1000).map(v => sanitizeInput(v, depth + 1));
  if (obj !== null && typeof obj === "object") {
    const sanitized: Record<string, unknown> = {};
    const entries = Object.entries(obj as Record<string, unknown>).slice(0, 100);
    for (const [k, v] of entries) {
      sanitized[k] = sanitizeInput(v, depth + 1);
    }
    return sanitized;
  }
  return obj;
}

function inputSanitizer(req: Request, _res: Response, next: NextFunction) {
  if (req.body) req.body = sanitizeInput(req.body);
  next();
}

/* ─── AUDIT LOG ─── */
function auditLog(req: Request, _res: Response, next: NextFunction) {
  const session = (req as any).session as any;
  const userId = session?.userId;
  if (userId && req.method !== "GET") {
    logger.info({
      audit: true,
      userId,
      method: req.method,
      path: req.path.split("?")[0],
    }, "Admin action");
  }
  next();
}

/* ─── LOGGING ─── */
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

/* ─── CORS ─── */
app.use(cors({ origin: true, credentials: true }));

/* ─── STRIPE WEBHOOK — raw body MUST be before json parser ─── */
app.use("/api/payments/webhooks/stripe", express.raw({ type: "application/json" }));

/* ─── BODY PARSING ─── */
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(inputSanitizer);

/* ─── SESSION ─── */
const sessionSecret = process.env["SESSION_SECRET"];
if (!sessionSecret) throw new Error("SESSION_SECRET environment variable is required");

app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    name: "velora.sid",
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
      sameSite: "lax",
    },
  }),
);

/* ─── RATE LIMITING ─── */
app.use("/api/auth/login", rateLimit(8, 60 * 1000));
app.use("/api/auth/register", rateLimit(5, 60 * 1000));
app.use("/api/auth/send-verification", rateLimit(3, 60 * 1000));
app.use("/api/admin", auditLog);
app.use("/api", rateLimit(300, 60 * 1000));

/* ─── ROUTES ─── */
app.use("/api", router);

/* ─── 404 ─── */
app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

startScheduler();

export default app;
