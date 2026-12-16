// Chooses which OS keystore client certificate, if any, goes to a server that
// asks for one during the TLS handshake (mTLS).
//
// Chromium only offers certificates whose issuer matches the server's acceptable
// CA list, and Electron's default is to send the first one to any host. That
// leaks the user's identity to every site the app talks to and gives no control
// when several certificates match, so the choice is made here instead:
//
// - Only hosts in the allowed set get a certificate (by default, the external
//   backend's host; GOOSE_CLIENT_CERT_HOSTS adds more, comma separated).
// - GOOSE_CLIENT_CERT_FINGERPRINT, GOOSE_CLIENT_CERT_SUBJECT and
//   GOOSE_CLIENT_CERT_ISSUER narrow the offered certificates. Every filter that
//   is set must match. When filters are set and nothing matches, no certificate
//   is sent rather than falling back to an arbitrary one.

export interface OfferedCertificate {
  subjectName: string;
  issuerName: string;
  fingerprint: string;
}

export interface ClientCertificatePreferences {
  hosts: string[];
  fingerprint?: string;
  subject?: string;
  issuer?: string;
}

export type ClientCertificateDecision<T extends OfferedCertificate> =
  { kind: 'send'; certificate: T; reason: string } | { kind: 'none'; reason: string };

const clean = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

export const normalizeHost = (host: string): string =>
  host
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');

// Chromium reports fingerprints as "sha256/<base64>"; users usually paste the
// colon separated hex form that openssl prints. Both compare equal here.
export const normalizeCertificateFingerprint = (fingerprint: string): string => {
  const value = fingerprint.trim();
  if (value.toLowerCase().startsWith('sha256/')) {
    return Buffer.from(value.slice('sha256/'.length), 'base64').toString('hex').toUpperCase();
  }
  return value
    .replace(/^sha256[:=]/i, '')
    .replace(/[:\s]/g, '')
    .toUpperCase();
};

export interface ClientCertificateSettings {
  fingerprint?: string;
  subject?: string;
  issuer?: string;
  extraHosts: string[];
}

export const defaultClientCertificateSettings: ClientCertificateSettings = { extraHosts: [] };

// Settings chosen in the app take precedence over environment variables, which
// remain the way an administrator or flavour sets defaults.
export const clientCertificatePreferences = (
  env: Record<string, string | undefined>,
  settings: ClientCertificateSettings | undefined,
  backendHost: string | null
): ClientCertificatePreferences => {
  const fromEnv = clientCertificatePreferencesFromEnv(env, backendHost);
  if (!settings) {
    return fromEnv;
  }
  const hosts = new Set(fromEnv.hosts);
  for (const host of settings.extraHosts ?? []) {
    if (host.trim()) {
      hosts.add(normalizeHost(host));
    }
  }
  return {
    hosts: [...hosts],
    fingerprint: clean(settings.fingerprint) ?? fromEnv.fingerprint,
    subject: clean(settings.subject) ?? fromEnv.subject,
    issuer: clean(settings.issuer) ?? fromEnv.issuer,
  };
};

const optionalString = (value: unknown): boolean =>
  value === undefined || (typeof value === 'string' && value.length <= 1024);

export const isClientCertificateSettings = (value: unknown): value is ClientCertificateSettings => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    optionalString(candidate.fingerprint) &&
    optionalString(candidate.subject) &&
    optionalString(candidate.issuer) &&
    Array.isArray(candidate.extraHosts) &&
    candidate.extraHosts.length <= 64 &&
    candidate.extraHosts.every((host) => typeof host === 'string' && host.length <= 253)
  );
};

export const clientCertificatePreferencesFromEnv = (
  env: Record<string, string | undefined>,
  backendHost: string | null
): ClientCertificatePreferences => {
  const hosts = new Set<string>();
  if (backendHost) {
    hosts.add(normalizeHost(backendHost));
  }
  for (const host of (env.GOOSE_CLIENT_CERT_HOSTS ?? '').split(',')) {
    if (host.trim()) {
      hosts.add(normalizeHost(host));
    }
  }

  return {
    hosts: [...hosts],
    fingerprint: clean(env.GOOSE_CLIENT_CERT_FINGERPRINT),
    subject: clean(env.GOOSE_CLIENT_CERT_SUBJECT),
    issuer: clean(env.GOOSE_CLIENT_CERT_ISSUER),
  };
};

const contains = (haystack: string, needle: string): boolean =>
  haystack.toLowerCase().includes(needle.toLowerCase());

export const selectClientCertificate = <T extends OfferedCertificate>(
  requestUrl: string,
  offered: T[],
  preferences: ClientCertificatePreferences
): ClientCertificateDecision<T> => {
  let host: string;
  try {
    host = normalizeHost(new URL(requestUrl).hostname);
  } catch {
    return { kind: 'none', reason: `unparseable URL ${requestUrl}` };
  }

  if (!preferences.hosts.includes(host)) {
    return { kind: 'none', reason: `${host} is not an mTLS backend host` };
  }

  if (offered.length === 0) {
    return { kind: 'none', reason: 'no certificate in the OS keystore matches the server CA list' };
  }

  const wanted = preferences.fingerprint
    ? normalizeCertificateFingerprint(preferences.fingerprint)
    : undefined;
  const matches = offered.filter(
    (certificate) =>
      (!wanted || normalizeCertificateFingerprint(certificate.fingerprint) === wanted) &&
      (!preferences.subject || contains(certificate.subjectName, preferences.subject)) &&
      (!preferences.issuer || contains(certificate.issuerName, preferences.issuer))
  );

  const filtered = Boolean(wanted || preferences.subject || preferences.issuer);
  if (matches.length === 0) {
    return {
      kind: 'none',
      reason: `none of ${offered.length} offered certificate(s) match the configured filters`,
    };
  }

  return {
    kind: 'send',
    certificate: matches[0],
    reason: filtered
      ? `matched configured filters (${matches.length} of ${offered.length})`
      : `first of ${offered.length} certificate(s) accepted by the server`,
  };
};
