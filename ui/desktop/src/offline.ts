const truthy = (value: string | undefined): boolean =>
  value !== undefined && ['1', 'true', 'yes'].includes(value.trim().toLowerCase());

// GOOSE_OFFLINE marks an air-gapped deployment: nothing should reach the public internet.
export const isOfflineDeployment = (env: Record<string, string | undefined>): boolean =>
  truthy(env.GOOSE_OFFLINE);

export const isTelemetryForcedOff = (env: Record<string, string | undefined>): boolean =>
  truthy(env.GOOSE_TELEMETRY_OFF) || isOfflineDeployment(env);
