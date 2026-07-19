const FALLBACK_ORIGIN = "http://localhost:3456";

function readInjectedOrigin(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const injected = (window as unknown as { __MOEREVIEW_HUB_URL__?: string }).__MOEREVIEW_HUB_URL__;
  return injected && injected.length > 0 ? injected : undefined;
}

export function getHubOrigin(): string {
  return readInjectedOrigin() ?? FALLBACK_ORIGIN;
}

export function getWsUrl(): string {
  const origin = getHubOrigin();
  const wsOrigin = origin.replace(/^http/, "ws");
  return `${wsOrigin}/ws`;
}
