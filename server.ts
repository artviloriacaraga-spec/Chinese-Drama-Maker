import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { initDatabase } from "./server/db.ts";
import { apiRouter } from "./server/routes/api.ts";

async function startServer() {
  initDatabase();

  const app = express();
  app.disable("x-powered-by");

  // Default JSON parser for standard API routes (upload route sets its own limit)
  app.use((req, res, next) => {
    if (req.path === "/api/upload") return next();
    express.json({ limit: "2mb" })(req, res, next);
  });

  app.use("/api", apiRouter);

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.resolve(distDir, "index.html"));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => {
    console.log(`Chinese Drama AI Studio server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
