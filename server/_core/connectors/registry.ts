// ─────────────────────────────────────────────────────────────────────────────
// Connector Registry
//
// Registers all available opportunity connectors. Connectors are instantiated
// lazily, with public board identifiers and server-only credentials resolved
// separately from environment variables.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  ConnectorConfig,
  ConnectorRegistration,
  OpportunityConnector,
} from "./base";
import { GreenhouseConnector } from "./greenhouse";
import { AshbyConnector } from "./ashby";
import { LeverConnector } from "./lever";
import { WorkopiaConnector } from "./workopia";

const registrations: ConnectorRegistration[] = [
  {
    id: "greenhouse",
    providerName: "Greenhouse Job Board",
    providerHost: "boards-api.greenhouse.io",
    capabilities: {
      supportsPagination: true,
      supportsRateLimitHeaders: true,
      requiresAuth: false,
    },
    rateLimit: { requestsPerMinute: 60 },
    createConnector: (config?: ConnectorConfig) =>
      new GreenhouseConnector(config),
  },
  {
    id: "ashby",
    providerName: "Ashby Public Job Postings",
    providerHost: "api.ashbyhq.com",
    capabilities: {
      supportsPagination: false,
      supportsRateLimitHeaders: false,
      requiresAuth: false,
    },
    rateLimit: { requestsPerMinute: 100 },
    createConnector: (config?: ConnectorConfig) => new AshbyConnector(config),
  },
  {
    id: "lever",
    providerName: "Lever Postings",
    providerHost: "api.lever.co",
    capabilities: {
      supportsPagination: true,
      supportsRateLimitHeaders: false,
      requiresAuth: false,
    },
    rateLimit: { requestsPerMinute: 100 },
    createConnector: (config?: ConnectorConfig) => new LeverConnector(config),
  },
  {
    id: "workopia",
    providerName: "Workopia UK Graduate Jobs",
    providerHost: "raw.githubusercontent.com",
    capabilities: {
      supportsPagination: false,
      supportsRateLimitHeaders: false,
      requiresAuth: false,
    },
    rateLimit: { requestsPerMinute: 30 },
    createConnector: (config?: ConnectorConfig) =>
      new WorkopiaConnector(config),
  },
];

/** Validate the per-source identifiers required by registered API connectors. */
export function validateConnectorSourceConfig(
  connectorId: string | null | undefined,
  config: unknown
): void {
  if (!connectorId) return;
  const identifiers: Record<string, string> = {
    ashby: "boardName",
    greenhouse: "boardToken",
    lever: "company",
  };
  const requiredKey = identifiers[connectorId];
  if (!requiredKey) return;
  const value =
    config && typeof config === "object"
      ? (config as Record<string, unknown>)[requiredKey]
      : undefined;
  if (typeof value !== "string" || !value.trim())
    throw new Error(
      `${connectorId} source requires a non-empty connectorConfig.${requiredKey}`
    );
}

export function listConnectors(): ConnectorRegistration[] {
  return registrations;
}

export function getConnector(id: string): ConnectorRegistration | undefined {
  return registrations.find(registration => registration.id === id);
}

export function createConnector(
  id: string,
  config?: ConnectorConfig
): OpportunityConnector | undefined {
  const registration = getConnector(id);
  if (!registration) return undefined;
  return registration.createConnector(config);
}

/** Resolve public identifiers and server-only credentials from environment variables. */
export function resolveConnectorConfig(
  connectorId: string,
  overrides: ConnectorConfig = {}
): ConnectorConfig {
  const defaults: ConnectorConfig = (() => {
    switch (connectorId) {
      case "greenhouse":
        return { boardToken: process.env.GREENHOUSE_BOARD_TOKEN };
      case "ashby":
        return {};
      case "lever":
        return { company: process.env.LEVER_COMPANY };
      default:
        return {};
    }
  })();
  const resolved = { ...defaults, ...overrides };
  if (connectorId === "ashby" && !resolved.boardName?.trim()) {
    // Compatibility for already-active sources created before boardName was
    // stored per source. New activation still requires explicit config.
    const legacyBoardName = process.env.ASHBY_BOARD_NAME?.trim();
    if (legacyBoardName) resolved.boardName = legacyBoardName;
  }
  return resolved;
}

/** Backwards-compatible resolver for callers that only need a secret credential. */
export function resolveApiKey(connectorId: string): string | undefined {
  return resolveConnectorConfig(connectorId).apiKey;
}
