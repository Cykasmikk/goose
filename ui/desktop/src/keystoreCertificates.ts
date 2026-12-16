import { execFile } from 'node:child_process';

export interface KeystoreCertificate {
  subject: string;
  issuer: string;
  friendlyName: string;
  notAfter: string;
  fingerprint: string;
  clientAuth: boolean;
}

export type KeystoreListing =
  | { supported: true; certificates: KeystoreCertificate[]; error?: string }
  | { supported: false; certificates: [] };

export interface OfferedCertificateRecord {
  subjectName: string;
  issuerName: string;
  fingerprint: string;
  notAfter: string;
}

export interface ClientCertificateRequestRecord {
  host: string;
  at: string;
  offered: OfferedCertificateRecord[];
  sent: string | null;
  reason: string;
}

export interface ClientCertificateStatus {
  backendHost: string | null;
  hosts: string[];
  keystore: KeystoreListing;
  recentRequests: ClientCertificateRequestRecord[];
}

const CLIENT_AUTH_OID = '1.3.6.1.5.5.7.3.2';

// SHA-256 over the DER bytes matches the fingerprint Chromium reports during the
// handshake, so a certificate picked here is the one select-client-certificate sends.
const LIST_PERSONAL_CERTIFICATES = `
$ErrorActionPreference = 'Stop'
$sha = [System.Security.Cryptography.SHA256]::Create()
$certs = @(Get-ChildItem Cert:\\CurrentUser\\My | Where-Object { $_.HasPrivateKey } | ForEach-Object {
  $eku = @($_.EnhancedKeyUsageList | ForEach-Object { $_.ObjectId })
  [pscustomobject]@{
    subject = $_.Subject
    issuer = $_.Issuer
    friendlyName = $_.FriendlyName
    notAfter = $_.NotAfter.ToUniversalTime().ToString('o')
    fingerprint = ([System.BitConverter]::ToString($sha.ComputeHash($_.RawData)) -replace '-', '')
    clientAuth = ($eku.Count -eq 0 -or $eku -contains '${CLIENT_AUTH_OID}')
  }
})
ConvertTo-Json -InputObject $certs -Compress
`;

export const parseKeystoreOutput = (stdout: string): KeystoreCertificate[] => {
  const trimmed = stdout.trim();
  if (!trimmed) {
    return [];
  }
  const parsed: unknown = JSON.parse(trimmed);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  return rows
    .filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null)
    .map((row) => ({
      subject: String(row.subject ?? ''),
      issuer: String(row.issuer ?? ''),
      friendlyName: String(row.friendlyName ?? ''),
      notAfter: String(row.notAfter ?? ''),
      fingerprint: String(row.fingerprint ?? '').toUpperCase(),
      clientAuth: row.clientAuth === true,
    }))
    .filter((certificate) => certificate.fingerprint.length === 64);
};

export const listKeystoreCertificates = (
  platform: string = process.platform
): Promise<KeystoreListing> => {
  if (platform !== 'win32') {
    return Promise.resolve({ supported: false, certificates: [] });
  }
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', LIST_PERSONAL_CERTIFICATES],
      { timeout: 15_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          resolve({ supported: true, certificates: [], error: stderr.trim() || error.message });
          return;
        }
        try {
          resolve({ supported: true, certificates: parseKeystoreOutput(stdout) });
        } catch (parseError) {
          resolve({ supported: true, certificates: [], error: String(parseError) });
        }
      }
    );
  });
};
