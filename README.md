# mcp-database

Universal MCP server for database access. Supports PostgreSQL, MySQL, SQLite, MongoDB, Redis, and MSSQL with configurable read-only or read/write access per connection.

Built with Bun and TypeScript.

## Quick Start

```bash
bun install
cp config.example.json config.json
# Edit config.json with your database connections
bun run start
```

## Config

Create a `config.json`:

```json
{
  "connections": [
    {
      "name": "prod-db",
      "type": "postgresql",
      "url": "postgresql://user:pass@localhost:5432/mydb",
      "readonly": true
    },
    {
      "name": "local-db",
      "type": "sqlite",
      "url": "./data.db",
      "readonly": false
    }
  ],
  "defaultConnection": "prod-db"
}
```

**Supported types:** `postgresql`, `mysql`, `sqlite`, `mongodb`, `redis`, `mssql`

Each connection has:
- `name` — unique identifier used in tool calls
- `type` — database type
- `url` — connection string
- `readonly` — `true` blocks all write operations

## Tools

| Tool | Description |
|------|-------------|
| `list_connections` | List all configured connections |
| `list_tables` | List tables/collections/key patterns |
| `describe_table` | Show schema for a table/collection |
| `query` | Run raw SQL, Redis command, or MongoDB query |
| `insert_rows` | Insert rows (blocked in readonly mode) |
| `update_rows` | Update rows by condition (blocked in readonly) |
| `delete_rows` | Delete rows by condition (blocked in readonly) |

All tools accept an optional `connection` parameter. If omitted, uses `defaultConnection`.

## Transport Modes

**stdio** (default — for Claude Code / Claude Desktop):

```bash
bun run start -- --config ./config.json
```

**SSE** (HTTP server):

```bash
bun run start:sse -- --config ./config.json --port 3000
```

## Claude Desktop Integration

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "database": {
      "command": "bun",
      "args": ["run", "/path/to/mcp-database/src/index.ts", "--config", "/path/to/config.json"]
    }
  }
}
```

## Claude Code Integration

Add to `.claude/settings.json`:

```json
{
  "mcpServers": {
    "database": {
      "command": "bun",
      "args": ["run", "/path/to/mcp-database/src/index.ts", "--config", "/path/to/config.json"]
    }
  }
}
```

## Database-Specific Notes

### MongoDB

The `query` tool accepts a JSON string:

```json
{"collection": "users", "method": "find", "filter": {"age": {"$gt": 25}}}
```

Supported methods: `find`, `aggregate`, `countDocuments`, `distinct`

### Redis

The `query` tool accepts raw Redis commands:

```
GET mykey
HGETALL myhash
KEYS user:*
```

For `insert_rows`, pass `{key: "mykey", value: "myvalue"}` or `{key: "myhash", value: {field1: "val1"}}`.

### SQLite

The `url` is the file path (or `:memory:` for in-memory).

## Development

```bash
bun run dev          # Watch mode
bun run test/e2e.ts  # Run E2E tests
```
