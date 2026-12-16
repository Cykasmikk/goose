import { describe, expect, it } from 'vitest';
import {
  clientCertificatePreferences,
  clientCertificatePreferencesFromEnv,
  isClientCertificateSettings,
  normalizeCertificateFingerprint,
  selectClientCertificate,
  type OfferedCertificate,
} from './clientCertificateSelection';

const hexFingerprint =
  'AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89';
const chromiumFingerprint = `sha256/${Buffer.from(hexFingerprint.replace(/:/g, ''), 'hex').toString('base64')}`;

const alice: OfferedCertificate = {
  subjectName: 'alice',
  issuerName: 'Corp Issuing CA',
  fingerprint: chromiumFingerprint,
};
const bob: OfferedCertificate = {
  subjectName: 'bob-device',
  issuerName: 'Other CA',
  fingerprint: 'sha256/AAAA',
};

const prefs = (env: Record<string, string> = {}) =>
  clientCertificatePreferencesFromEnv(env, 'goose.example.com');

describe('normalizeCertificateFingerprint', () => {
  it('treats Chromium base64 and openssl hex forms as equal', () => {
    expect(normalizeCertificateFingerprint(chromiumFingerprint)).toBe(
      normalizeCertificateFingerprint(hexFingerprint)
    );
    expect(normalizeCertificateFingerprint(`sha256=${hexFingerprint.toLowerCase()}`)).toBe(
      normalizeCertificateFingerprint(hexFingerprint)
    );
  });
});

describe('selectClientCertificate', () => {
  it('sends no certificate to hosts other than the backend', () => {
    const decision = selectClientCertificate('https://evil.example.net/', [alice], prefs());
    expect(decision.kind).toBe('none');
  });

  it('sends the first offered certificate to the backend when no filters are set', () => {
    const decision = selectClientCertificate(
      'https://goose.example.com/acp',
      [alice, bob],
      prefs()
    );
    expect(decision).toMatchObject({ kind: 'send', certificate: alice });
  });

  it('matches host case-insensitively and ignores a trailing dot', () => {
    const decision = selectClientCertificate('https://GOOSE.example.com./', [alice], prefs());
    expect(decision.kind).toBe('send');
  });

  it('allows extra hosts from GOOSE_CLIENT_CERT_HOSTS', () => {
    const decision = selectClientCertificate(
      'https://proxy.internal/',
      [alice],
      prefs({ GOOSE_CLIENT_CERT_HOSTS: ' proxy.internal , other.internal' })
    );
    expect(decision.kind).toBe('send');
  });

  it('picks the certificate matching subject and issuer filters', () => {
    const decision = selectClientCertificate(
      'https://goose.example.com/',
      [alice, bob],
      prefs({ GOOSE_CLIENT_CERT_SUBJECT: 'BOB', GOOSE_CLIENT_CERT_ISSUER: 'other' })
    );
    expect(decision).toMatchObject({ kind: 'send', certificate: bob });
  });

  it('picks the certificate matching a hex fingerprint', () => {
    const decision = selectClientCertificate(
      'https://goose.example.com/',
      [bob, alice],
      prefs({ GOOSE_CLIENT_CERT_FINGERPRINT: hexFingerprint })
    );
    expect(decision).toMatchObject({ kind: 'send', certificate: alice });
  });

  it('fails closed when filters match nothing', () => {
    const decision = selectClientCertificate(
      'https://goose.example.com/',
      [alice, bob],
      prefs({ GOOSE_CLIENT_CERT_SUBJECT: 'carol' })
    );
    expect(decision.kind).toBe('none');
  });

  it('sends nothing when the keystore offers nothing', () => {
    expect(selectClientCertificate('https://goose.example.com/', [], prefs()).kind).toBe('none');
  });

  it('sends nothing when there is no backend and no extra hosts', () => {
    const decision = selectClientCertificate(
      'https://goose.example.com/',
      [alice],
      clientCertificatePreferencesFromEnv({}, null)
    );
    expect(decision.kind).toBe('none');
  });
});

describe('clientCertificatePreferences', () => {
  it('lets settings override environment filters and adds extra hosts', () => {
    const preferences = clientCertificatePreferences(
      { GOOSE_CLIENT_CERT_SUBJECT: 'env-subject', GOOSE_CLIENT_CERT_ISSUER: 'Env CA' },
      { fingerprint: 'AB:CD', subject: ' ', extraHosts: ['Gateway.Example.'] },
      'backend.example'
    );
    expect(preferences).toEqual({
      hosts: ['backend.example', 'gateway.example'],
      fingerprint: 'AB:CD',
      subject: 'env-subject',
      issuer: 'Env CA',
    });
  });

  it('falls back to the environment when no settings are stored', () => {
    expect(
      clientCertificatePreferences({ GOOSE_CLIENT_CERT_HOSTS: 'a.example' }, undefined, null)
    ).toEqual({
      hosts: ['a.example'],
      fingerprint: undefined,
      subject: undefined,
      issuer: undefined,
    });
  });
});

describe('isClientCertificateSettings', () => {
  it('accepts well formed settings and rejects anything else', () => {
    expect(isClientCertificateSettings({ extraHosts: [] })).toBe(true);
    expect(isClientCertificateSettings({ fingerprint: 'AB', extraHosts: ['h'] })).toBe(true);
    expect(isClientCertificateSettings({ extraHosts: 'h' })).toBe(false);
    expect(isClientCertificateSettings({ fingerprint: 5, extraHosts: [] })).toBe(false);
    expect(isClientCertificateSettings(null)).toBe(false);
    expect(isClientCertificateSettings([])).toBe(false);
  });
});
