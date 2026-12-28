import { describe, it, expect, beforeEach } from 'vitest';
import {
  AGREEMENT_STORAGE_KEY,
  AGREEMENT_VERSION,
  clearAgreementDecision,
  isAgreementAcceptedForCurrentVersion,
  readAgreementState,
  saveAgreementDecision,
} from '../data/agreement';
import { logger, redactSensitiveText } from '../utils/logger';

describe('User Agreement persistence & version handling', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('records agreement acceptance locally with version and timestamp', () => {
    expect(isAgreementAcceptedForCurrentVersion()).toBe(false);

    const state = saveAgreementDecision(true);
    expect(state.accepted).toBe(true);
    expect(state.version).toBe(AGREEMENT_VERSION);
    expect(Number.isNaN(Date.parse(state.timestamp))).toBe(false);
    expect(isAgreementAcceptedForCurrentVersion()).toBe(true);
  });

  it('keeps external discovery disabled when declined', () => {
    const state = saveAgreementDecision(false);
    expect(state.accepted).toBe(false);
    expect(isAgreementAcceptedForCurrentVersion()).toBe(false);
    expect(readAgreementState()?.accepted).toBe(false);
  });

  it('requires re-acceptance when stored agreement version is outdated', () => {
    localStorage.setItem(
      AGREEMENT_STORAGE_KEY,
      JSON.stringify({
        version: '0.9.0',
        accepted: true,
        timestamp: '2025-01-01T00:00:00.000Z',
      })
    );
    expect(isAgreementAcceptedForCurrentVersion()).toBe(false);

    clearAgreementDecision();
    expect(readAgreementState()).toBeNull();
  });

  it('redacts API keys and bearer tokens from logs', () => {
    const redacted = redactSensitiveText(
      'Request failed: https://www.googleapis.com/youtube/v3/search?q=test&key=AIzaSyDummyKeyValue1234567890&token=secret123 Bearer abc.def.ghi'
    );
    expect(redacted).not.toContain('AIzaSyDummyKeyValue1234567890');
    expect(redacted).not.toContain('secret123');
    expect(redacted).not.toContain('abc.def.ghi');
    expect(redacted).toContain('[REDACTED]');

    logger.clearLogs();
    logger.warn('TestScope', 'Failed with key=AIzaSyDummySecretKey1234567890');
    const logs = logger.getRecentLogs();
    expect(logs[0].message).not.toContain('AIzaSyDummySecretKey1234567890');
  });
});
