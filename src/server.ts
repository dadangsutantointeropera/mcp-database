import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AppConfig, ConnectionConfig } from "./types.ts";
import { createAdapter, type DatabaseAdapter } from "./adapters/index.ts";
import { isWriteQuery, assertNotReadonly } from "./utils/readonly-guard.ts";

interface ManagedConnection {
  config: ConnectionConfig;
  adapter: DatabaseAdapter;
}

export async function createMcpServer(appConfig: AppConfig) {
  const server = new McpServer({
    name: "mcp-database",
    version: "1.0.0",
  });

  const connections = new Map<string, ManagedConnection>();
  for (const connConfig of appConfig.connections) {
    const adapter = createAdapter(connConfig);
    try {
      await adapter.connect();
      connections.set(connConfig.name, { config: connConfig, adapter });
      console.error(
        `Connected to ${connConfig.type}: ${connConfig.name} (${connConfig.readonly ? "readonly" : "read/write"})`,
      );
    } catch (err) {
      console.error(`Failed to connect to ${connConfig.name}: ${err}`);
    }
  }

  function getConnection(name?: string): ManagedConnection {
    const connName = name || appConfig.defaultConnection;
    const conn = connections.get(connName);
    if (!conn) {
      const available = Array.from(connections.keys()).join(", ");
      throw new Error(`Connection "${connName}" not found. Available: ${available}`);
    }
    return conn;
  }

  // Tool: list_connections
  server.tool(
    "list_connections",
    "List all configured database connections with their types and access modes",
    {},
    async () => {
      const list = Array.from(connections.values()).map((c) => ({
        name: c.config.name,
        type: c.config.type,
        readonly: c.config.readonly,
        isDefault: c.config.name === appConfig.defaultConnection,
      }));
      return { content: [{ type: "text", text: JSON.stringify(list, null, 2) }] };
    },
  );

  // Tool: list_tables
  server.tool(
    "list_tables",
    "List tables, collections, or key patterns in a database",
    {
      connection: z.string().optional().describe("Connection name (uses default if omitted)"),
    },
    async ({ connection }) => {
      const conn = getConnection(connection);
      const tables = await conn.adapter.listTables();
      return { content: [{ type: "text", text: JSON.stringify(tables, null, 2) }] };
    },
  );

  // Tool: describe_table
  server.tool(
    "describe_table",
    "Show schema, columns, and indexes for a table or collection",
    {
      table: z.string().describe("Table or collection name"),
      connection: z.string().optional().describe("Connection name (uses default if omitted)"),
    },
    async ({ table, connection }) => {
      const conn = getConnection(connection);
      const columns = await conn.adapter.describeTable(table);
      return { content: [{ type: "text", text: JSON.stringify(columns, null, 2) }] };
    },
  );

  // Tool: query
  server.tool(
    "query",
    "Run a raw SQL query, Redis command, or MongoDB JSON query. For MongoDB: {\"collection\": \"name\", \"method\": \"find\", \"filter\": {}}. For Redis: \"GET key\" or \"HGETALL key\".",
    {
      sql: z.string().describe("SQL query, Redis command, or MongoDB JSON query"),
      connection: z.string().optional().describe("Connection name (uses default if omitted)"),
    },
    async ({ sql, connection }) => {
      const conn = getConnection(connection);
      if (conn.config.readonly && isWriteQuery(sql, conn.config.type)) {
        throw new Error(`Connection "${conn.config.name}" is read-only. Write queries are not allowed.`);
      }
      const result = await conn.adapter.query(sql);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  );

  // Tool: insert_rows
  server.tool(
    "insert_rows",
    "Insert one or more rows into a table or collection",
    {
      table: z.string().describe("Table or collection name"),
      rows: z.array(z.record(z.unknown())).describe("Array of row objects to insert"),
      connection: z.string().optional().describe("Connection name (uses default if omitted)"),
    },
    async ({ table, rows, connection }) => {
      const conn = getConnection(connection);
      assertNotReadonly(conn.config.readonly, conn.config.name, "insert_rows");
      const count = await conn.adapter.insertRows(table, rows);
      return { content: [{ type: "text", text: `Inserted ${count} row(s)` }] };
    },
  );

  // Tool: update_rows
  server.tool(
    "update_rows",
    "Update rows matching a condition in a table or collection",
    {
      table: z.string().describe("Table or collection name"),
      condition: z.record(z.unknown()).describe("Key-value pairs for WHERE/filter condition"),
      values: z.record(z.unknown()).describe("Key-value pairs of columns/fields to update"),
      connection: z.string().optional().describe("Connection name (uses default if omitted)"),
    },
    async ({ table, condition, values, connection }) => {
      const conn = getConnection(connection);
      assertNotReadonly(conn.config.readonly, conn.config.name, "update_rows");
      const count = await conn.adapter.updateRows(table, condition, values);
      return { content: [{ type: "text", text: `Updated ${count} row(s)` }] };
    },
  );

  // Tool: delete_rows
  server.tool(
    "delete_rows",
    "Delete rows matching a condition from a table or collection",
    {
      table: z.string().describe("Table or collection name"),
      condition: z.record(z.unknown()).describe("Key-value pairs for WHERE/filter condition"),
      connection: z.string().optional().describe("Connection name (uses default if omitted)"),
    },
    async ({ table, condition, connection }) => {
      const conn = getConnection(connection);
      assertNotReadonly(conn.config.readonly, conn.config.name, "delete_rows");
      const count = await conn.adapter.deleteRows(table, condition);
      return { content: [{ type: "text", text: `Deleted ${count} row(s)` }] };
    },
  );

  const cleanup = async () => {
    for (const [name, conn] of connections) {
      try {
        await conn.adapter.disconnect();
        console.error(`Disconnected: ${name}`);
      } catch (e) {
        console.error(`Error disconnecting ${name}:`, e);
      }
    }
  };

  return { server, cleanup };
}
