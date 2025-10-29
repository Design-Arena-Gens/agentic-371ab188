import { NextRequest, NextResponse } from "next/server";
import { isIP } from "node:net";

type ProxyCheckResponse = {
  status?: string;
  [ip: string]: any;
};

type SimpleRequestInit = RequestInit & {
  headers?: Record<string, string>;
};

const SOURCE_LINKS = [
  { label: "ipwho.is", href: "https://ipwhois.io/documentation" },
  { label: "ipapi", href: "https://ipapi.co/api/#complete-location" },
  { label: "ipinfo", href: "https://ipinfo.io/developers" },
  { label: "proxycheck.io", href: "https://proxycheck.io/api/" }
];

const TIMEOUT_MS = 5000;

function extractIpFromRequest(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const [first] = forwarded.split(",").map((part) => part.trim());
    if (first) {
      return normalizeIp(first);
    }
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    return normalizeIp(realIp);
  }

  return null;
}

function normalizeIp(raw: string): string | null {
  if (!raw) return null;
  const purified = raw.replace(/^::ffff:/, "");
  return isIP(purified) ? purified : null;
}

function isPrivateIp(ip: string): boolean {
  if (!ip) return true;

  if (ip.includes(":")) {
    // IPv6 checks
    if (ip === "::1") return true;
    if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // unique local addresses fc00::/7
    if (ip.startsWith("fe80")) return true; // link-local fe80::/10
    return false;
  }

  if (ip.startsWith("10.")) return true;
  if (ip.startsWith("127.")) return true;
  if (ip.startsWith("192.168.")) return true;

  const secondOctet = parseInt(ip.split(".")[1] ?? "0", 10);
  if (ip.startsWith("172.") && secondOctet >= 16 && secondOctet <= 31) {
    return true;
  }

  return false;
}

async function safeFetch<T>(url: string, init: SimpleRequestInit = {}): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        ...init.headers,
        "user-agent": init.headers?.["user-agent"] ?? "Agentic-IP-Dashboard/1.0"
      },
      cache: "no-store"
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as T;
  } catch (error) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest) {
  const clientIp = extractIpFromRequest(request);

  if (!clientIp) {
    return NextResponse.json(
      {
        success: false,
        error: "Unable to detect your public IP. Please ensure you are accessing from a public network.",
        sources: SOURCE_LINKS
      },
      { status: 200 }
    );
  }

  const publicFacing = !isPrivateIp(clientIp);

  const [ipwhois, ipapi, ipinfo, proxycheck] = await Promise.all([
    safeFetch<any>(`https://ipwho.is/${clientIp}`),
    safeFetch<any>(`https://ipapi.co/${clientIp}/json/`),
    safeFetch<any>(`https://ipinfo.io/${clientIp}/json`),
    safeFetch<ProxyCheckResponse>(
      `https://proxycheck.io/v2/${clientIp}?vpn=1&asn=1&node=1&time=1&risk=1&port=1&seen=1&days=7&ver=2`
    )
  ]);

  const proxyInsight = proxycheck && proxycheck[clientIp] ? proxycheck[clientIp] : null;

  const coordinates = ipwhois?.location
    ? {
        latitude: ipwhois.location.latitude ?? ipapi?.latitude ?? null,
        longitude: ipwhois.location.longitude ?? ipapi?.longitude ?? null
      }
    : {
        latitude: ipapi?.latitude ?? null,
        longitude: ipapi?.longitude ?? null
      };

  const responsePayload = {
    success: true,
    ip: clientIp,
    isPublic: publicFacing,
    timestamp: new Date().toISOString(),
    location: {
      continent: ipwhois?.continent ?? ipapi?.continent_code ?? null,
      country: ipwhois?.country ?? ipapi?.country_name ?? null,
      countryCode: ipwhois?.country_code ?? ipapi?.country_code_iso3 ?? ipapi?.country_code ?? null,
      region: ipwhois?.region ?? ipapi?.region ?? ipapi?.region_code ?? null,
      city: ipwhois?.city ?? ipapi?.city ?? null,
      postalCode: ipwhois?.postal ?? ipapi?.postal ?? null,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      timezone: ipwhois?.timezone?.id ?? ipapi?.timezone ?? null,
      currency: ipwhois?.currency?.code ?? ipapi?.currency ?? null,
      isp: ipwhois?.connection?.isp ?? ipapi?.org ?? null
    },
    network: {
      asn: ipwhois?.connection?.asn ?? ipapi?.asn ?? proxyInsight?.asn?.asn ?? null,
      asOrganization:
        ipwhois?.connection?.org ?? ipapi?.asn_org ?? proxyInsight?.asn?.organisation ?? null,
      isp: ipwhois?.connection?.isp ?? ipapi?.org ?? proxyInsight?.provider ?? null,
      connectionType:
        proxyInsight?.type ?? ipwhois?.connection?.type ?? proxyInsight?.asn?.type ?? null,
      hostname: ipinfo?.hostname ?? ipwhois?.connection?.domain ?? ipapi?.hostname ?? null,
      network: ipapi?.network ?? null,
      domains: Array.isArray(ipinfo?.domains) ? ipinfo?.domains : [],
      proxyType: proxyInsight?.proxy ?? null
    },
    security: {
      isVpn: Boolean(proxyInsight?.vpn) || Boolean(proxyInsight?.proxy) || Boolean(proxyInsight?.type?.includes("vpn")),
      vpnProvider: proxyInsight?.provider ?? proxyInsight?.organisation ?? null,
      isHosting: proxyInsight?.type === "hosting" || ipwhois?.connection?.type === "hosting" || false,
      riskScore: proxyInsight?.risk ?? null,
      lastSeenHuman: proxyInsight?.last_seen_human ?? null,
      cityConfidence: proxyInsight?.city_confidence ?? null,
      fraudScore: proxyInsight?.fraud_score ?? null,
      tor: Boolean(proxyInsight?.tor) || Boolean(proxyInsight?.type?.includes("tor")),
      proxy: Boolean(proxyInsight?.proxy)
    },
    metadata: {
      organization: ipinfo?.org ?? ipapi?.org ?? ipwhois?.connection?.org ?? null,
      hostname: ipinfo?.hostname ?? null,
      serviceProvider: proxyInsight?.provider ?? ipwhois?.connection?.isp ?? ipapi?.org ?? null,
      lookupSources: SOURCE_LINKS
    }
  };

  if (!publicFacing) {
    return NextResponse.json(
      {
        ...responsePayload,
        success: false,
        warning:
          "The detected address appears to be private. Connect through a public network or deploy this app to view public-facing details."
      },
      { status: 200 }
    );
  }

  return NextResponse.json(responsePayload, { status: 200 });
}
