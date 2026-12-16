import { describe, expect, it } from 'vitest';
import { listKeystoreCertificates, parseKeystoreOutput } from './keystoreCertificates';

const fingerprint = 'ab'.repeat(32);

describe('parseKeystoreOutput', () => {
  it('reads a single PowerShell object, an array, or nothing', () => {
    const row = {
      subject: 'CN=Ricky, O=Example',
      issuer: 'CN=Example Issuing CA',
      friendlyName: '',
      notAfter: '2027-06-01T00:00:00.0000000Z',
      fingerprint,
      clientAuth: true,
    };
    expect(parseKeystoreOutput(JSON.stringify(row))).toEqual([
      { ...row, fingerprint: fingerprint.toUpperCase() },
    ]);
    expect(parseKeystoreOutput(JSON.stringify([row, row]))).toHaveLength(2);
    expect(parseKeystoreOutput('')).toEqual([]);
    expect(parseKeystoreOutput('[]')).toEqual([]);
  });

  it('drops rows without a SHA-256 fingerprint', () => {
    expect(
      parseKeystoreOutput(JSON.stringify([{ subject: 'CN=x', fingerprint: 'short' }]))
    ).toEqual([]);
  });
});

describe('listKeystoreCertificates', () => {
  it('reports the store as unsupported off Windows', async () => {
    await expect(listKeystoreCertificates('darwin')).resolves.toEqual({
      supported: false,
      certificates: [],
    });
  });
});
