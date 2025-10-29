import { NextResponse } from "next/server";
import { performance } from "node:perf_hooks";

type TargetKey = "google" | "cloudflare" | "opendns" | "quad9";

type TargetDefinition = {
  key: TargetKey;
  name: string;
  resolver: string;
  description: string;
  url: string;
  headers?: Record<string, string>;
};

const DNS_TARGETS: TargetDefinition[] = [
  {
    key: "google",
    name: "Google Public DNS",
    resolver: "8.8.8.8",
    description: "Global anycast resolver operated by Google.",
    url: "https://dns.google/resolve?name=example.com&type=A"
  },
  {
    key: "cloudflare",
    name: "Cloudflare DNS",
    resolver: "1.1.1.1",
    description: "Privacy-first resolver built on Cloudflare's global network.",
    url: "https://cloudflare-dns.com/dns-query?name=example.com&type=A",
    headers: {
      accept: "application/dns-json"
    }
  },
  {
    key: "opendns",
    name: "Cisco OpenDNS",
    resolver: "208.67.222.222",
    description: "Enterprise-grade resolver with built-in filtering.",
    url: "https://doh.opendns.com/dns-query?name=example.com&type=A",
    headers: {
      accept: "application/dns-json"
    }
  },
  {
    key: "quad9",
    name: "Quad9",
    resolver: "9.9.9.9",
    description: "Security-focused resolver with threat blocking.",
    url: "https://dns.quad9.net/dns-query?name=example.com&type=A",
    headers: {
      accept: "application/dns-json"
    }
  }
];

const TIMEOUT_MS = 6000;

export async function GET() {
  const promises = DNS_TARGETS.map(async (target) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const startedAt = performance.now();

    try {
      const response = await fetch(target.url, {
        method: "GET",
        headers: {
          "user-agent": "Agentic-IP-Dashboard/1.0",
          ...target.headers
        },
        signal: controller.signal,
        cache: "no-store"
      });

      const latency = Math.round(performance.now() - startedAt);

      if (!response.ok) {
        return {
          key: target.key,
          name: target.name,
          resolver: target.resolver,
          success: false,
          latencyMs: latency,
          status: response.status,
          error: `HTTP ${response.status}`
        };
      }

      return {
        key: target.key,
        name: target.name,
        resolver: target.resolver,
        success: true,
        latencyMs: latency,
        status: response.status,
        description: target.description
      };
    } catch (error) {
      return {
        key: target.key,
        name: target.name,
        resolver: target.resolver,
        success: false,
        latencyMs: null,
        status: null,
        error: error instanceof Error ? error.message : "Unknown error"
      };
    } finally {
      clearTimeout(timeout);
    }
  });

  const results = await Promise.all(promises);

  return NextResponse.json({
    timestamp: new Date().toISOString(),
    targets: results
  });
}
