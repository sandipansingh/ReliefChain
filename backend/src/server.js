import app from "./app.js";
import config from "./config/index.js";
import logger from "./utils/logger.js";
import {
  startEventListener,
  stopEventListener,
} from "./services/eventListener.js";
import { seedDemoData } from "./seed.js";

async function main() {
  // Seed demo data so the UI has content even without on-chain events
  seedDemoData();

  startEventListener();

  const server = app.listen(config.port, () => {
    logger.info(
      `ReliefChain API running on port ${config.port} [${config.env}]`,
    );
  });

  const shutdown = (signal) => {
    logger.info(`${signal} received — shutting down gracefully`);
    stopEventListener();
    server.close(() => {
      logger.info("HTTP server closed");
      process.exit(0);
    });
    setTimeout(() => {
      logger.error("Forced shutdown after timeout");
      process.exit(1);
    }, 10_000);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (reason) =>
    logger.error("Unhandled Rejection:", reason),
  );
  process.on("uncaughtException", (err) => {
    logger.error("Uncaught Exception:", err);
    shutdown("uncaughtException");
  });
}

main().catch((err) => {
  logger.error("Failed to start server:", err);
  process.exit(1);
});
