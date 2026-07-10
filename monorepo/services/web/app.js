"use strict";

const http = require("node:http");

function handler(request, response) {
  const path = new URL(request.url ?? "/", "http://fixture.invalid").pathname;
  let status = 404;
  let payload = { code: "not_found" };
  if (request.method === "GET" && path === "/healthz") {
    status = 200;
    payload = { status: "ok" };
  } else if (request.method === "GET" && path === "/version") {
    status = 200;
    payload = { runtime: "node", version: "monorepo-web-v1" };
  }
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-length": Buffer.byteLength(body),
    "content-type": "application/json; charset=utf-8",
  });
  response.end(body);
}

function start() {
  const port = Number(process.env.PORT ?? "8080");
  const server = http.createServer(handler);
  server.listen(port, "0.0.0.0", () => {
    console.log(JSON.stringify({ event: "listening", port }));
  });
  return server;
}

if (require.main === module) {
  start();
}

module.exports = { handler, start };
