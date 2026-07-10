"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { QUERY_TIMEOUT_MILLISECONDS, createDatabase } = require("../src/database");

test("database adapter retries initialization and parameterizes marker writes", async () => {
  let pool;
  class FakePool {
    constructor(config) {
      this.calls = [];
      this.closed = false;
      this.config = config;
      this.createAttempts = 0;
      this.markerHash = null;
      pool = this;
    }

    on(event, handler) {
      assert.equal(event, "error");
      assert.equal(typeof handler, "function");
    }

    async query(query) {
      this.calls.push(query);
      if (query.text.startsWith("CREATE TABLE")) {
        this.createAttempts += 1;
        if (this.createAttempts === 1) {
          throw new Error("transient fixture error");
        }
        return { rows: [] };
      }
      if (query.text.startsWith("INSERT INTO")) {
        this.markerHash = query.values[0];
        return { rows: [] };
      }
      if (query.text.startsWith("SELECT marker_hash")) {
        return { rows: [{ marker_hash: this.markerHash }] };
      }
      throw new Error("unexpected query in test");
    }

    async end() {
      this.closed = true;
    }
  }

  const database = createDatabase("postgres://fixture.invalid/database", FakePool);
  await assert.rejects(database.writeMarkerHash("first"), /transient fixture error/);
  await database.writeMarkerHash("second");
  assert.equal(pool.createAttempts, 2);
  assert.equal(pool.config.max, 2);
  assert.equal(pool.config.query_timeout, QUERY_TIMEOUT_MILLISECONDS);
  assert.equal(pool.config.statement_timeout, QUERY_TIMEOUT_MILLISECONDS);
  assert.equal(await database.readMarkerHash(), "second");

  assert.equal(
    pool.calls.every((call) => call.query_timeout === QUERY_TIMEOUT_MILLISECONDS),
    true,
  );
  const insert = pool.calls.find((call) => call.text.startsWith("INSERT INTO"));
  assert.deepEqual(insert.values, ["second"]);
  assert.equal(insert.text.includes("second"), false);

  await database.close();
  assert.equal(pool.closed, true);
});

test("database adapter remains disabled without a connection string", () => {
  assert.equal(createDatabase(""), null);
});
