import { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  defaultClientCertificateSettings,
  normalizeCertificateFingerprint,
  type ClientCertificateSettings,
} from '../../../clientCertificateSelection';
import type { ClientCertificateStatus } from '../../../keystoreCertificates';
import { Button } from '../../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../ui/card';
import { Input } from '../../ui/input';
import { defineMessages, useIntl } from '../../../i18n';

const i18n = defineMessages({
  title: { id: 'clientCertificate.title', defaultMessage: 'Client Certificate (mTLS)' },
  description: {
    id: 'clientCertificate.description',
    defaultMessage:
      'Choose which certificate from your Windows certificate store goose presents to your backend.',
  },
  backendHost: { id: 'clientCertificate.backendHost', defaultMessage: 'Sent only to: {hosts}' },
  noHosts: {
    id: 'clientCertificate.noHosts',
    defaultMessage:
      'No backend is configured yet, so no certificate is sent. Add a host below or set an external backend.',
  },
  automatic: { id: 'clientCertificate.automatic', defaultMessage: 'Automatic' },
  automaticDetail: {
    id: 'clientCertificate.automaticDetail',
    defaultMessage: 'Send the first certificate the server accepts.',
  },
  loading: { id: 'clientCertificate.loading', defaultMessage: 'Reading certificate store...' },
  noCertificates: {
    id: 'clientCertificate.noCertificates',
    defaultMessage: 'No personal certificates with a private key were found.',
  },
  unsupported: {
    id: 'clientCertificate.unsupported',
    defaultMessage:
      'Listing the certificate store is only available on Windows. Certificates your backend asked for appear under Recent handshakes.',
  },
  storeError: {
    id: 'clientCertificate.storeError',
    defaultMessage: 'Could not read the certificate store: {error}',
  },
  expires: { id: 'clientCertificate.expires', defaultMessage: 'Expires {date}' },
  expired: { id: 'clientCertificate.expired', defaultMessage: 'Expired' },
  notClientAuth: {
    id: 'clientCertificate.notClientAuth',
    defaultMessage: 'Not for client sign-in',
  },
  issuedBy: { id: 'clientCertificate.issuedBy', defaultMessage: 'Issued by {issuer}' },
  advanced: { id: 'clientCertificate.advanced', defaultMessage: 'Advanced' },
  subjectLabel: {
    id: 'clientCertificate.subjectLabel',
    defaultMessage: 'Subject contains (used when no certificate is picked above)',
  },
  issuerLabel: {
    id: 'clientCertificate.issuerLabel',
    defaultMessage: 'Issuer contains (for example your CA name)',
  },
  hostsLabel: {
    id: 'clientCertificate.hostsLabel',
    defaultMessage: 'Extra hosts that may receive the certificate (comma separated)',
  },
  save: { id: 'clientCertificate.save', defaultMessage: 'Save' },
  saved: { id: 'clientCertificate.saved', defaultMessage: 'Client certificate settings saved' },
  saveFailed: {
    id: 'clientCertificate.saveFailed',
    defaultMessage: 'Could not save client certificate settings',
  },
  refresh: { id: 'clientCertificate.refresh', defaultMessage: 'Refresh' },
  recent: { id: 'clientCertificate.recent', defaultMessage: 'Recent handshakes' },
  sent: { id: 'clientCertificate.sent', defaultMessage: 'Sent {subject}' },
  notSent: { id: 'clientCertificate.notSent', defaultMessage: 'No certificate sent' },
  restartNote: {
    id: 'clientCertificate.restartNote',
    defaultMessage:
      'Changes apply to new connections. Restart goose if a connection was already made with another certificate.',
  },
});

const commonName = (distinguishedName: string): string =>
  /CN=([^,]+)/i.exec(distinguishedName)?.[1]?.trim() ?? distinguishedName;

const splitHosts = (value: string): string[] =>
  value
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);

export default function ClientCertificateSection() {
  const intl = useIntl();
  const [settings, setSettings] = useState<ClientCertificateSettings>(
    defaultClientCertificateSettings
  );
  const [status, setStatus] = useState<ClientCertificateStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState('');
  const [issuer, setIssuer] = useState('');
  const [extraHosts, setExtraHosts] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [stored, current] = await Promise.all([
        window.electron.getSetting('clientCertificate'),
        window.electron.getClientCertificateStatus(),
      ]);
      const value = stored ?? defaultClientCertificateSettings;
      setSettings(value);
      setSubject(value.subject ?? '');
      setIssuer(value.issuer ?? '');
      setExtraHosts((value.extraHosts ?? []).join(', '));
      setStatus(current);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(
    async (next: ClientCertificateSettings) => {
      try {
        await window.electron.setSetting('clientCertificate', next);
        setSettings(next);
        setStatus(await window.electron.getClientCertificateStatus());
        toast.success(intl.formatMessage(i18n.saved));
      } catch {
        toast.error(intl.formatMessage(i18n.saveFailed));
      }
    },
    [intl]
  );

  const selected = settings.fingerprint
    ? normalizeCertificateFingerprint(settings.fingerprint)
    : null;

  const offeredSubjects = useMemo(() => {
    const names = new Map<string, string>();
    for (const request of status?.recentRequests ?? []) {
      for (const offered of request.offered) {
        names.set(normalizeCertificateFingerprint(offered.fingerprint), offered.subjectName);
      }
    }
    return names;
  }, [status]);

  const keystore = status?.keystore;
  const now = Date.now();

  return (
    <section className="space-y-4 pr-4 pb-8 mt-1">
      <Card className="pb-2 rounded-lg">
        <CardHeader className="pb-0">
          <CardTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              {intl.formatMessage(i18n.title)}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="gap-2"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {intl.formatMessage(i18n.refresh)}
            </Button>
          </CardTitle>
          <CardDescription>{intl.formatMessage(i18n.description)}</CardDescription>
        </CardHeader>
        <CardContent className="px-4 py-2 space-y-4">
          <p className="text-xs text-text-secondary" data-testid="client-cert-hosts">
            {status && status.hosts.length > 0
              ? intl.formatMessage(i18n.backendHost, { hosts: status.hosts.join(', ') })
              : intl.formatMessage(i18n.noHosts)}
          </p>

          {loading && !status ? (
            <div className="flex items-center gap-2 py-4 text-sm text-text-secondary">
              <Loader2 className="h-4 w-4 animate-spin" />
              {intl.formatMessage(i18n.loading)}
            </div>
          ) : (
            <div className="divide-y divide-border-primary rounded border border-border-primary">
              <CertificateOption
                checked={!selected}
                title={intl.formatMessage(i18n.automatic)}
                detail={intl.formatMessage(i18n.automaticDetail)}
                onSelect={() => void save({ ...settings, fingerprint: undefined })}
                testId="client-cert-automatic"
              />
              {keystore?.supported &&
                keystore.certificates.map((certificate) => {
                  const expired = Date.parse(certificate.notAfter) < now;
                  const tags = [
                    expired
                      ? intl.formatMessage(i18n.expired)
                      : intl.formatMessage(i18n.expires, {
                          date: new Date(certificate.notAfter).toLocaleDateString(),
                        }),
                    ...(certificate.clientAuth ? [] : [intl.formatMessage(i18n.notClientAuth)]),
                  ];
                  return (
                    <CertificateOption
                      key={certificate.fingerprint}
                      checked={selected === certificate.fingerprint}
                      title={certificate.friendlyName || commonName(certificate.subject)}
                      detail={intl.formatMessage(i18n.issuedBy, {
                        issuer: commonName(certificate.issuer),
                      })}
                      tags={tags}
                      muted={expired || !certificate.clientAuth}
                      onSelect={() =>
                        void save({ ...settings, fingerprint: certificate.fingerprint })
                      }
                      testId="client-cert-option"
                    />
                  );
                })}
            </div>
          )}

          {keystore && !keystore.supported && (
            <p className="text-xs text-text-secondary">{intl.formatMessage(i18n.unsupported)}</p>
          )}
          {keystore?.supported && keystore.error && (
            <p className="text-xs text-text-danger">
              {intl.formatMessage(i18n.storeError, { error: keystore.error })}
            </p>
          )}
          {keystore?.supported && !keystore.error && keystore.certificates.length === 0 && (
            <p className="text-xs text-text-secondary">{intl.formatMessage(i18n.noCertificates)}</p>
          )}

          <details className="text-sm">
            <summary className="cursor-pointer text-text-secondary">
              {intl.formatMessage(i18n.advanced)}
            </summary>
            <div className="mt-3 space-y-3">
              <label className="block space-y-1">
                <span className="text-xs text-text-secondary">
                  {intl.formatMessage(i18n.subjectLabel)}
                </span>
                <Input value={subject} onChange={(event) => setSubject(event.target.value)} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-text-secondary">
                  {intl.formatMessage(i18n.issuerLabel)}
                </span>
                <Input value={issuer} onChange={(event) => setIssuer(event.target.value)} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-text-secondary">
                  {intl.formatMessage(i18n.hostsLabel)}
                </span>
                <Input
                  value={extraHosts}
                  onChange={(event) => setExtraHosts(event.target.value)}
                  placeholder="gateway.example.internal"
                />
              </label>
              <Button
                size="sm"
                onClick={() =>
                  void save({
                    ...settings,
                    subject: subject.trim() || undefined,
                    issuer: issuer.trim() || undefined,
                    extraHosts: splitHosts(extraHosts),
                  })
                }
              >
                {intl.formatMessage(i18n.save)}
              </Button>
            </div>
          </details>

          {status && status.recentRequests.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-medium text-text-secondary">
                {intl.formatMessage(i18n.recent)}
              </h4>
              {status.recentRequests.map((request) => (
                <div key={request.host} className="text-xs" data-testid="client-cert-request">
                  <div className="flex items-center gap-2 text-text-primary">
                    {request.sent && <BadgeCheck className="h-3 w-3" />}
                    <span className="font-mono">{request.host}</span>
                    <span className="text-text-secondary">
                      {request.sent
                        ? intl.formatMessage(i18n.sent, {
                            subject:
                              offeredSubjects.get(normalizeCertificateFingerprint(request.sent)) ??
                              request.sent,
                          })
                        : intl.formatMessage(i18n.notSent)}
                    </span>
                  </div>
                  <p className="text-text-secondary">{request.reason}</p>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-text-secondary">{intl.formatMessage(i18n.restartNote)}</p>
        </CardContent>
      </Card>
    </section>
  );
}

function CertificateOption({
  checked,
  title,
  detail,
  tags = [],
  muted = false,
  onSelect,
  testId,
}: {
  checked: boolean;
  title: string;
  detail: string;
  tags?: string[];
  muted?: boolean;
  onSelect: () => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      data-testid={testId}
      className={`flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-background-secondary ${
        muted ? 'opacity-60' : ''
      }`}
    >
      <span
        className={`mt-1 h-3 w-3 shrink-0 rounded-full border ${
          checked ? 'border-text-primary bg-text-primary' : 'border-border-secondary'
        }`}
      />
      <span className="min-w-0">
        <span className="block text-sm text-text-primary">{title}</span>
        <span className="block text-xs text-text-secondary">{detail}</span>
        {tags.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded border border-border-primary px-1.5 py-0.5 text-[11px] text-text-secondary"
              >
                {tag}
              </span>
            ))}
          </span>
        )}
      </span>
    </button>
  );
}
