"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { createDatabase } = require("../src/database");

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

    async query(sql, parameters) {
      this.calls.push({ sql, parameters });
      if (sql.startsWith("CREATE TABLE")) {
        this.createAttempts += 1;
        if (this.createAttempts === 1) {
          throw new Error("transient fixture error");
        }
        return { rows: [] };
      }
      if (sql.startsWith("INSERT INTO")) {
        this.markerHash = parameters[0];
        return { rows: [] };
      }
      if (sql.startsWith("SELECT marker_hash")) {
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
  assert.equal(pool.config.query_timeout, 5000);
  assert.equal(pool.config.statement_timeout, 5000);
  assert.equal(await database.readMarkerHash(), "second");

  const insert = pool.calls.find((call) => call.sql.startsWith("INSERT INTO"));
  assert.deepEqual(insert.parameters, ["second"]);
  assert.equal(insert.sql.includes("second"), false);

  await database.close();
  assert.equal(pool.closed, true);
});

test("database adapter remains disabled without a connection string", () => {
  assert.equal(createDatabase(""), null);
});
