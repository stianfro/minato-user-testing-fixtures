"use strict";

const TABLE = "minato_fixture_marker";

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
    query_timeout: 5000,
    statement_timeout: 5000,
  });
  pool.on("error", () => {
    console.error(JSON.stringify({ event: "database_pool_error" }));
  });

  let initialization;
  function initialize() {
    if (!initialization) {
      initialization = pool.query(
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
      await pool.query(
        `INSERT INTO ${TABLE} (slot, marker_hash, updated_at) ` +
          "VALUES ('current', $1, NOW()) " +
          "ON CONFLICT (slot) DO UPDATE " +
          "SET marker_hash = EXCLUDED.marker_hash, updated_at = NOW()",
        [markerHash],
      );
    },

    async readMarkerHash() {
      await initialize();
      const result = await pool.query(
        `SELECT marker_hash FROM ${TABLE} WHERE slot = 'current'`,
      );
      return result.rows.length === 1 ? result.rows[0].marker_hash : null;
    },

    async close() {
      await pool.end();
    },
  };
}

module.exports = { createDatabase };
