import { readFileSync } from "fs";
import type { AppConfig, DatabaseType } from "./types.ts";

const VALID_TYPES: DatabaseType[] = ["postgresql", "mysql", "sqlite", "mongodb", "redis", "mssql"];

export function loadConfig(configPath: string): AppConfig {
  const raw = readFileSync(configPath, "utf-8");
  const config = JSON.parse(raw) as AppConfig;

  if (!config.connections || !Array.isArray(config.connections) || config.connections.length === 0) {
    throw new Error("Config must have at least one connection");
  }

  const names = new Set<string>();
  for (const conn of config.connections) {
    if (!conn.name || !conn.type || !conn.url) {
      throw new Error("Connection missing required fields: name, type, url");
    }
    if (!VALID_TYPES.includes(conn.type)) {
      throw new Error(
        `Invalid database type "${conn.type}" for connection "${conn.name}". Valid: ${VALID_TYPES.join(", ")}`,
      );
    }
    if (names.has(conn.name)) {
      throw new Error(`Duplicate connection name: "${conn.name}"`);
    }
    names.add(conn.name);
    conn.readonly = conn.readonly ?? false;
  }

  config.defaultConnection = config.defaultConnection ?? config.connections[0]!.name;
  if (!names.has(config.defaultConnection)) {
    throw new Error(`Default connection "${config.defaultConnection}" not found in connections`);
  }

  return config;
}
