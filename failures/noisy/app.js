"use strict";

const http = require("node:http");

const port = Number(process.env.PORT ?? "8080");
const server = http.createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://fixture.invalid").pathname;
  const isHealth = request.method === "GET" && path === "/healthz";
  const isVersion = request.method === "GET" && path === "/version";
  const status = isHealth || isVersion ? 200 : 404;
  const payload = isHealth
    ? { status: "ok" }
    : isVersion
      ? { runtime: "node", version: "noisy-v1" }
      : { code: "not_found" };
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-length": Buffer.byteLength(body),
    "content-type": "application/json; charset=utf-8",
  });
  response.end(body);
});

server.listen(port, "0.0.0.0", () => {
  console.log(JSON.stringify({ event: "listening", port }));
});
