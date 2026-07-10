"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const test = require("node:test");

const { handler } = require("../app");

test("monorepo web fixture reports health and version", async () => {
  const server = http.createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const health = await fetch(`${baseUrl}/healthz`);
    assert.deepEqual(await health.json(), { status: "ok" });
    const version = await fetch(`${baseUrl}/version`);
    assert.deepEqual(await version.json(), {
      runtime: "node",
      version: "monorepo-web-v1",
    });
  } finally {
    server.close();
    await once(server, "close");
  }
});
