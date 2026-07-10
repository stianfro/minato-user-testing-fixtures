"use strict";

const crypto = require("node:crypto");
const http = require("node:http");

const BODY_LIMIT_BYTES = 2048;
const MARKER_LIMIT_CHARACTERS = 128;

class RequestError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function readPublicEnvironment() {
  const result = {};
  if (typeof process.env.FIXTURE_VERSION === "string") {
    result.FIXTURE_VERSION = process.env.FIXTURE_VERSION;
  }
  if (typeof process.env.APP_MODE === "string") {
    result.APP_MODE = process.env.APP_MODE;
  }
  if (typeof process.env.PUBLIC_TEST_VALUE === "string") {
    result.PUBLIC_TEST_VALUE = process.env.PUBLIC_TEST_VALUE;
  }
  return result;
}

function sendJson(response, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body),
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
    ...headers,
  });
  response.end(body);
}

async function readJson(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= BODY_LIMIT_BYTES) {
      chunks.push(chunk);
    }
  }
  if (length > BODY_LIMIT_BYTES) {
    throw new RequestError(413, "body_too_large");
  }
  if (length === 0) {
    throw new RequestError(400, "json_body_required");
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "invalid_json");
  }
}

function markerHash(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function createServer(options = {}) {
  const database = options.database ?? null;
  const fixtureVersion = options.fixtureVersion ?? process.env.FIXTURE_VERSION ?? "development";
  const publicEnvironment = options.publicEnvironment ?? readPublicEnvironment();
  const log = options.log ?? ((entry) => console.log(JSON.stringify(entry)));

  async function route(request, response) {
    const method = request.method ?? "GET";
    const url = new URL(request.url ?? "/", "http://fixture.invalid");
    let status = 500;

    try {
      if (method === "GET" && url.pathname === "/") {
        status = 200;
        sendJson(response, status, {
          service: "minato-primary-probe",
          version: fixtureVersion,
          routes: [
            "/healthz",
            "/fixture-version",
            "/env-probe",
            "/custom-check",
            "/db/marker/write",
            "/db/marker/read",
          ],
        });
        return;
      }

      if (method === "GET" && url.pathname === "/healthz") {
        status = 200;
        sendJson(response, status, { status: "ok" });
        return;
      }

      if (
        method === "GET" &&
        (url.pathname === "/fixture-version" || url.pathname === "/version")
      ) {
        status = 200;
        sendJson(response, status, { version: fixtureVersion });
        return;
      }

      if (
        method === "GET" &&
        (url.pathname === "/env-probe" || url.pathname === "/env")
      ) {
        status = 200;
        sendJson(response, status, { environment: publicEnvironment });
        return;
      }

      if (
        method === "GET" &&
        (url.pathname === "/custom-check" || url.pathname === "/auth-check")
      ) {
        if (request.headers["x-fixture-access"] !== "allow") {
          status = 401;
          sendJson(response, status, { authorized: false, code: "fixture_header_required" });
          return;
        }
        status = 200;
        sendJson(response, status, { authorized: true });
        return;
      }

      const isMarkerWritePath =
        url.pathname === "/db/marker/write" || url.pathname === "/db/marker";
      const isMarkerReadPath =
        url.pathname === "/db/marker/read" || url.pathname === "/db/marker";

      if (isMarkerWritePath && method === "POST") {
        if (!database) {
          status = 503;
          sendJson(response, status, { code: "database_not_configured" });
          return;
        }
        const body = await readJson(request);
        const marker = body && body.marker;
        if (typeof marker !== "string" || marker.length === 0) {
          throw new RequestError(400, "marker_required");
        }
        if ([...marker].length > MARKER_LIMIT_CHARACTERS) {
          throw new RequestError(422, "marker_too_long");
        }
        const hash = markerHash(marker);
        await database.writeMarkerHash(hash);
        status = 200;
        sendJson(response, status, { markerHash: hash });
        return;
      }

      if (isMarkerReadPath && method === "GET") {
        if (!database) {
          status = 503;
          sendJson(response, status, { code: "database_not_configured" });
          return;
        }
        const hash = await database.readMarkerHash();
        if (hash === null) {
          status = 404;
          sendJson(response, status, { code: "marker_not_found" });
          return;
        }
        status = 200;
        sendJson(response, status, { markerHash: hash });
        return;
      }

      if (isMarkerWritePath || isMarkerReadPath) {
        status = 405;
        const allow = url.pathname === "/db/marker/write"
          ? "POST"
          : url.pathname === "/db/marker/read"
            ? "GET"
            : "GET, POST";
        sendJson(response, status, { code: "method_not_allowed" }, { allow });
        return;
      }

      status = 404;
      sendJson(response, status, { code: "not_found" });
    } catch (error) {
      if (error instanceof RequestError) {
        status = error.status;
        sendJson(response, status, { code: error.code });
      } else {
        status = 503;
        sendJson(response, status, { code: "database_operation_failed" });
      }
    } finally {
      log({ event: "request", method, path: url.pathname, status });
    }
  }

  return http.createServer((request, response) => {
    route(request, response).catch(() => {
      if (!response.headersSent) {
        sendJson(response, 500, { code: "internal_error" });
      } else {
        response.end();
      }
    });
  });
}

module.exports = {
  BODY_LIMIT_BYTES,
  MARKER_LIMIT_CHARACTERS,
  createServer,
  markerHash,
  readPublicEnvironment,
};
