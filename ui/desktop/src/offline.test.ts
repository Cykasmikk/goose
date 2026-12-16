import { describe, expect, it } from 'vitest';
import { isOfflineDeployment, isTelemetryForcedOff } from './offline';

describe('offline deployment flags', () => {
  it('reads common truthy spellings', () => {
    expect(isOfflineDeployment({ GOOSE_OFFLINE: '1' })).toBe(true);
    expect(isOfflineDeployment({ GOOSE_OFFLINE: 'TRUE' })).toBe(true);
    expect(isOfflineDeployment({ GOOSE_OFFLINE: '0' })).toBe(false);
    expect(isOfflineDeployment({})).toBe(false);
  });

  it('turns telemetry off when offline or explicitly disabled', () => {
    expect(isTelemetryForcedOff({ GOOSE_OFFLINE: '1' })).toBe(true);
    expect(isTelemetryForcedOff({ GOOSE_TELEMETRY_OFF: 'true' })).toBe(true);
    expect(isTelemetryForcedOff({})).toBe(false);
  });
});
