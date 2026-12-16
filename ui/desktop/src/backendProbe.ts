import { WebContentsView } from 'electron';

// Chromium only runs client certificate selection for WebContents-originated
// requests, so mTLS backends are unreachable from main-process net.request.
// These probes go through an offscreen view on the renderer partition to share
// the network path the ACP WebSocket uses. A WebContentsView is not a window, so
// it does not affect the window-all-closed lifecycle.
const PROBE_PARTITION = 'persist:goose';

type ProbeResult =
  | { ok: true; status: number; statusText: string; url: string; headers: [string, string][] }
  | { ok: false; message: string };

export interface ProbeRequestResult {
  status: number;
  statusText: string;
  url: string;
  headers: [string, string][];
}

let probeView: WebContentsView | null = null;
let probeOrigin: string | null = null;

const getProbeView = async (origin: string): Promise<WebContentsView> => {
  if (probeView && !probeView.webContents.isDestroyed() && probeOrigin === origin) {
    return probeView;
  }

  closeBackendProbe();
  probeView = new WebContentsView({
    webPreferences: {
      partition: PROBE_PARTITION,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  probeOrigin = origin;
  // The document must share the backend's origin, otherwise its fetches are
  // cross-origin and blocked before a client certificate is ever requested.
  await probeView.webContents.loadURL(origin).catch(() => undefined);
  return probeView;
};

const abortable = <T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> => {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.reject(new Error('Request aborted'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new Error('Request aborted'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
};

// Redirects are followed by the renderer because a manual redirect yields an
// opaque response with no Location header, so per-hop inspection is not possible
// on this path. Only the final response is reported.
export const probeRequest = async (
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal
): Promise<ProbeRequestResult> => {
  const view = await abortable(getProbeView(new URL(url).origin), signal);
  const request = JSON.stringify({ url, headers });

  const result: ProbeResult = await abortable(
    view.webContents.executeJavaScript(`
    (async () => {
      const request = ${request};
      try {
        const response = await fetch(request.url, { headers: request.headers });
        return {
          ok: true,
          status: response.status,
          statusText: response.statusText,
          url: response.url,
          headers: [...response.headers.entries()],
        };
      } catch (error) {
        return { ok: false, message: String((error && error.message) || error) };
      }
    })()
  `) as Promise<ProbeResult>,
    signal
  );

  if (result.ok !== true) {
    throw new Error(result.message);
  }

  return {
    status: result.status,
    statusText: result.statusText,
    url: result.url,
    headers: result.headers,
  };
};

export const closeBackendProbe = (): void => {
  if (probeView && !probeView.webContents.isDestroyed()) {
    probeView.webContents.close();
  }
  probeView = null;
  probeOrigin = null;
};
