"use strict";

const TABLE = "minato_fixture_marker";
const QUERY_TIMEOUT_MILLISECONDS = 5000;

function createDatabase(connectionString = process.env.DATABASE_URL, poolConstructor = null) {
  if (typeof connectionString !== "string" || connectionString.length === 0) {
    return null;
  }

  const Pool = poolConstructor ?? require("pg").Pool;
  const pool = new Pool({
    connectionString,
    application_name: "minato-user-testing-fixture",
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    max: 2,
    query_timeout: QUERY_TIMEOUT_MILLISECONDS,
    statement_timeout: QUERY_TIMEOUT_MILLISECONDS,
  });
  pool.on("error", () => {
    console.error(JSON.stringify({ event: "database_pool_error" }));
  });

  function execute(text, values) {
    const query = {
      query_timeout: QUERY_TIMEOUT_MILLISECONDS,
      text,
    };
    if (values !== undefined) {
      query.values = values;
    }
    return pool.query(query);
  }

  let initialization;
  function initialize() {
    if (!initialization) {
      initialization = execute(
        `CREATE TABLE IF NOT EXISTS ${TABLE} (` +
          "slot TEXT PRIMARY KEY, " +
          "marker_hash TEXT NOT NULL, " +
          "updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
      ).catch((error) => {
        initialization = undefined;
        throw error;
      });
    }
    return initialization;
  }

  return {
    async writeMarkerHash(markerHash) {
      await initialize();
      await execute(
        `INSERT INTO ${TABLE} (slot, marker_hash, updated_at) ` +
          "VALUES ('current', $1, NOW()) " +
          "ON CONFLICT (slot) DO UPDATE " +
          "SET marker_hash = EXCLUDED.marker_hash, updated_at = NOW()",
        [markerHash],
      );
    },

    async readMarkerHash() {
      await initialize();
      const result = await execute(
        `SELECT marker_hash FROM ${TABLE} WHERE slot = 'current'`,
      );
      return result.rows.length === 1 ? result.rows[0].marker_hash : null;
    },

    async close() {
      await pool.end();
    },
  };
}

module.exports = { QUERY_TIMEOUT_MILLISECONDS, createDatabase };
