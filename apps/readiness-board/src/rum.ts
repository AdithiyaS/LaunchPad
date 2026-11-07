interface RuntimeConfig {
  env?: string;
  version?: string;
  ddApplicationId?: string;
  ddClientToken?: string;
  ddSite?: string;
}

declare global {
  interface Window {
    __LAUNCHPAD_CONFIG__?: RuntimeConfig;
  }
}

/**
 * Starts Datadog RUM only when the container provides credentials (see nginx config.js).
 * Session replay is off and user input is masked: the board must never capture sensitive data.
 * The SDK is loaded lazily so environments without RUM don't download it.
 */
export async function startRum(): Promise<void> {
  const cfg = window.__LAUNCHPAD_CONFIG__;
  if (!cfg?.ddApplicationId || !cfg.ddClientToken) return;
  const { datadogRum } = await import('@datadog/browser-rum');
  datadogRum.init({
    applicationId: cfg.ddApplicationId,
    clientToken: cfg.ddClientToken,
    site: cfg.ddSite ?? 'datadoghq.com',
    service: 'readiness-board',
    env: cfg.env ?? 'unknown',
    version: cfg.version ?? 'unknown',
    sessionSampleRate: 100,
    sessionReplaySampleRate: 0,
    defaultPrivacyLevel: 'mask-user-input',
    trackResources: true,
    trackLongTasks: true,
    allowedTracingUrls: [(url) => url.startsWith(`${window.location.origin}/api/`)],
  });
}
