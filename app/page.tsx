"use client";

import { useEffect, useMemo, useState } from "react";

type LookupSource = {
  label: string;
  href: string;
};

type IpInfoResponse = {
  success: boolean;
  ip?: string;
  isPublic?: boolean;
  timestamp?: string;
  location?: {
    continent?: string | null;
    country?: string | null;
    countryCode?: string | null;
    region?: string | null;
    city?: string | null;
    postalCode?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    timezone?: string | null;
    currency?: string | null;
    isp?: string | null;
  };
  network?: {
    asn?: string | null;
    asOrganization?: string | null;
    isp?: string | null;
    connectionType?: string | null;
    hostname?: string | null;
    network?: string | null;
    domains?: string[];
    proxyType?: string | null;
  };
  security?: {
    isVpn?: boolean;
    vpnProvider?: string | null;
    isHosting?: boolean;
    riskScore?: string | number | null;
    lastSeenHuman?: string | null;
    cityConfidence?: number | null;
    fraudScore?: string | number | null;
    tor?: boolean;
    proxy?: boolean;
  };
  metadata?: {
    organization?: string | null;
    hostname?: string | null;
    serviceProvider?: string | null;
    lookupSources?: LookupSource[];
  };
  warning?: string;
  error?: string;
  sources?: LookupSource[];
};

type PingResult = {
  key: string;
  name: string;
  resolver: string;
  success: boolean;
  latencyMs: number | null;
  status: number | null;
  error?: string;
  description?: string;
};

type PingResponse = {
  timestamp: string;
  targets: PingResult[];
};

const formatLatency = (latency: number | null) => {
  if (latency === null) return "–";
  if (latency < 1) return `${(latency * 1000).toFixed(1)} μs`;
  return `${latency} ms`;
};

const badgeClass = (state: "ok" | "warn" | "danger" | "neutral") => {
  switch (state) {
    case "ok":
      return "badge success";
    case "warn":
      return "badge warning";
    case "danger":
      return "badge danger";
    default:
      return "badge neutral";
  }
};

export default function Home() {
  const [ipData, setIpData] = useState<IpInfoResponse | null>(null);
  const [ipLoading, setIpLoading] = useState<boolean>(true);
  const [ipError, setIpError] = useState<string | null>(null);

  const [pingResults, setPingResults] = useState<PingResult[]>([]);
  const [pingLoading, setPingLoading] = useState<boolean>(false);
  const [pingError, setPingError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const fetchIpData = async () => {
      setIpLoading(true);
      setIpError(null);

      try {
        const response = await fetch("/api/ip-info", { cache: "no-store" });

        if (!response.ok) {
          throw new Error(`Unexpected status ${response.status}`);
        }

        const data: IpInfoResponse = await response.json();

        if (!isMounted) return;

        if (!data.success) {
          setIpError(data.error ?? data.warning ?? "Unable to resolve your network details.");
        }

        setIpData(data);
      } catch (error) {
        if (!isMounted) return;
        const message = error instanceof Error ? error.message : "Unknown error";
        setIpError(message);
      } finally {
        if (isMounted) {
          setIpLoading(false);
        }
      }
    };

    fetchIpData();

    return () => {
      isMounted = false;
    };
  }, []);

  const handlePing = async () => {
    setPingLoading(true);
    setPingError(null);

    try {
      const response = await fetch("/api/ping", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Unexpected status ${response.status}`);
      }

      const data: PingResponse = await response.json();
      setPingResults(data.targets);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      setPingError(message);
      setPingResults([]);
    } finally {
      setPingLoading(false);
    }
  };

  const vpnBadge = useMemo(() => {
    if (!ipData?.security) return null;
    const { isVpn, vpnProvider, proxy, tor, isHosting } = ipData.security;
    if (isVpn) {
      return (
        <span className={badgeClass("danger")}>
          VPN Active{vpnProvider ? ` · ${vpnProvider}` : ""}
        </span>
      );
    }

    if (proxy || tor) {
      return <span className={badgeClass("warn")}>Proxy/Tor Detected</span>;
    }

    if (isHosting) {
      return <span className={badgeClass("warn")}>Hosting Network</span>;
    }

    return <span className={badgeClass("ok")}>
      Residential Network
    </span>;
  }, [ipData?.security]);

  return (
    <main className="page-wrapper">
      <section className="page-header">
        <div className="hero-highlight">Intelligent Network Telemetry</div>
        <h1>Understand your device&apos;s presence on the public internet.</h1>
        <p>
          This dashboard blends live IP intelligence with actionable network diagnostics. Learn how
          the world sees your device, assess privacy posture, and benchmark latency against leading
          DNS resolvers in a single glance.
        </p>
        {ipData?.ip ? (
          <div className="status-grid">
            <div className="status-tile">
              <label>Public IP</label>
              <span>{ipData.ip}</span>
            </div>
            <div className="status-tile">
              <label>Visibility</label>
              <span>{ipData.isPublic ? "Publicly Reachable" : "Private / NAT"}</span>
            </div>
            <div className="status-tile">
              <label>Timezone</label>
              <span>{ipData.location?.timezone ?? "—"}</span>
            </div>
            <div className="status-tile">
              <label>Resolved</label>
              <span>{ipData.timestamp ? new Date(ipData.timestamp).toLocaleString() : "—"}</span>
            </div>
          </div>
        ) : ipLoading ? (
          <span className="loading">Mapping network footprint…</span>
        ) : null}
        {ipError ? <span className="error">{ipError}</span> : null}
      </section>

      <section className="glass-panel">
        <div className="grid cols-2">
          <article className="data-card">
            <h2>Location & Presence</h2>
            <div className="data-grid">
              <div className="data-item">
                <label>Country</label>
                <span>
                  {ipData?.location?.country ?? "—"}
                  {ipData?.location?.countryCode ? ` (${ipData.location.countryCode})` : ""}
                </span>
              </div>
              <div className="data-item">
                <label>Region</label>
                <span>{ipData?.location?.region ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>City</label>
                <span>{ipData?.location?.city ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>Postal Code</label>
                <span>{ipData?.location?.postalCode ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>Latitude</label>
                <span>{ipData?.location?.latitude ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>Longitude</label>
                <span>{ipData?.location?.longitude ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>Currency</label>
                <span>{ipData?.location?.currency ?? "—"}</span>
              </div>
            </div>
          </article>

          <article className="data-card">
            <h2>Network Identity</h2>
            <div className="data-grid">
              <div className="data-item">
                <label>Hostname</label>
                <span>{ipData?.network?.hostname ?? ipData?.metadata?.hostname ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>ISP / Provider</label>
                <span>{ipData?.network?.isp ?? ipData?.metadata?.serviceProvider ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>ASN</label>
                <span>{ipData?.network?.asn ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>Autonomous System</label>
                <span>{ipData?.network?.asOrganization ?? ipData?.metadata?.organization ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>Network</label>
                <span>{ipData?.network?.network ?? "—"}</span>
              </div>
              <div className="data-item">
                <label>Connection Type</label>
                <span>{ipData?.network?.connectionType ?? "—"}</span>
              </div>
            </div>
          </article>

          <article className="data-card">
            <h2>Security Posture</h2>
            <div className="ping-results" style={{ gap: "0.75rem" }}>
              {vpnBadge}
              <div className="status-grid">
                <div className="status-tile">
                  <label>Proxy</label>
                  <span>{ipData?.security?.proxy ? "Detected" : "No"}</span>
                </div>
                <div className="status-tile">
                  <label>Tor</label>
                  <span>{ipData?.security?.tor ? "Detected" : "No"}</span>
                </div>
                <div className="status-tile">
                  <label>Risk Score</label>
                  <span>{ipData?.security?.riskScore ?? "—"}</span>
                </div>
                <div className="status-tile">
                  <label>City Confidence</label>
                  <span>
                    {ipData?.security?.cityConfidence != null
                      ? `${ipData.security.cityConfidence}%`
                      : "—"}
                  </span>
                </div>
              </div>
              <div className="divider" />
              <div className="data-grid">
                <div className="data-item">
                  <label>Last Seen</label>
                  <span>{ipData?.security?.lastSeenHuman ?? "—"}</span>
                </div>
                <div className="data-item">
                  <label>Fraud Score</label>
                  <span>{ipData?.security?.fraudScore ?? "—"}</span>
                </div>
                <div className="data-item">
                  <label>VPN Provider</label>
                  <span>{ipData?.security?.vpnProvider ?? "—"}</span>
                </div>
                <div className="data-item">
                  <label>Proxy Type</label>
                  <span>{ipData?.network?.proxyType ?? "—"}</span>
                </div>
              </div>
            </div>
          </article>

          <article className="data-card">
            <h2>DNS Latency Pulse</h2>
            <div className="ping-controls">
              <button className="ping-button" onClick={handlePing} disabled={pingLoading}>
                {pingLoading ? "Benchmarking resolvers…" : "Ping Major DNS Providers"}
              </button>
              {pingError ? <span className="error">{pingError}</span> : null}
              <div className="ping-results">
                {pingResults.length === 0 && !pingLoading ? (
                  <span className="muted">Trigger a benchmark to reveal latency insights.</span>
                ) : null}
                {pingResults.map((result) => (
                  <div className="ping-row" key={result.key}>
                    <div>
                      <strong>{result.name}</strong>
                      <div className="muted">
                        {result.resolver} · {result.description ?? "Authoritative resolver"}
                      </div>
                    </div>
                    <div>
                      {result.success ? (
                        <span className={badgeClass("ok")}>
                          {formatLatency(result.latencyMs)} latency
                        </span>
                      ) : (
                        <span className={badgeClass("danger")}>
                          {result.error ?? "Timeout"}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </article>
        </div>

        <div className="divider" />

        <div className="data-grid">
          <div className="data-card" style={{ background: "rgba(79, 124, 255, 0.08)" }}>
            <h2>Reverse Domains</h2>
            {ipData?.network?.domains && ipData.network.domains.length > 0 ? (
              <div className="source-list">
                {ipData.network.domains.map((domain) => (
                  <span key={domain} className="badge neutral">
                    {domain}
                  </span>
                ))}
              </div>
            ) : (
              <span className="muted">No domains associated with this hostname were returned.</span>
            )}
          </div>

          <div className="data-card" style={{ background: "rgba(49, 209, 88, 0.12)" }}>
            <h2>Source Transparency</h2>
            <div className="source-list">
              {(ipData?.metadata?.lookupSources ?? ipData?.sources ?? []).map((source) => (
                <a key={source.href} href={source.href} target="_blank" rel="noreferrer">
                  {source.label}
                </a>
              ))}
            </div>
            <span className="muted">
              Data is enriched across multiple open intelligence providers. Results are best-effort and
              may vary based on the resolver&apos;s regional coverage.
            </span>
          </div>
        </div>
      </section>

      <footer>
        &copy; {new Date().getFullYear()} Network Insight Dashboard · Crafted for real-time telemetry
        and diagnostics.
      </footer>
    </main>
  );
}
