"use strict";

const { createDatabase } = require("./database");
const { createServer } = require("./server");

function readPort(value) {
  const port = Number(value ?? "8080");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer from 1 to 65535");
  }
  return port;
}

const database = createDatabase();
const server = createServer({ database });
const port = readPort(process.env.PORT);

server.listen(port, "0.0.0.0", () => {
  console.log(JSON.stringify({ event: "listening", port }));
});

async function shutdown(signal) {
  console.log(JSON.stringify({ event: "shutdown", signal }));
  server.close(async () => {
    if (database) {
      await database.close();
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

module.exports = { readPort };
