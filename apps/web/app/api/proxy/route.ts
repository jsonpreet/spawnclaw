import { NextRequest, NextResponse } from "next/server";

const SPAWN_AGENT_URL =
  process.env.NEXT_PUBLIC_SPAWN_AGENT_URL || "http://localhost:3002";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
const PROXY_TIMEOUT_MS = 15_000;

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const path = searchParams.get("path");

  if (!path) {
    return NextResponse.json(
      { error: "path parameter required" },
      { status: 400 },
    );
  }

  const authHeader = request.headers.get("authorization");
  const isSpawnAgentRoute =
    path.startsWith("/pairing/") ||
    path.startsWith("/whatsapp/") ||
    path.startsWith("/analytics/") ||
    path.startsWith("/logs/") ||
    path.startsWith("/status/") ||
    path.startsWith("/restart");
  const baseUrl = isSpawnAgentRoute ? SPAWN_AGENT_URL : API_URL;
  const url = `${baseUrl}${path}`;

  try {
    console.log(`[Proxy GET] Forwarding to: ${url}`);
    if (authHeader)
      console.log(
        `[Proxy GET] With Auth Header: ${authHeader.substring(0, 15)}...`,
      );

    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };

    if (authHeader) {
      headers["Authorization"] = authHeader;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
    const response = await fetch(url, {
      method: "GET",
      headers,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const contentType = response.headers.get("content-type") ?? "";
    let data: unknown;
    try {
      data = contentType.includes("application/json")
        ? await response.json()
        : { error: await response.text() || "Non-JSON response" };
    } catch {
      data = { error: "Invalid response from upstream" };
    }

    if (!response.ok) {
      return NextResponse.json(
        typeof data === "object" && data !== null && "error" in data
          ? data
          : { error: "Upstream error", data },
        { status: response.status },
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    const err = error as Error & { cause?: { code?: string } };
    const message = err.message;
    const cause = err.cause?.code ?? (err.name === "AbortError" ? "ETIMEDOUT" : "");
    console.error("Proxy GET error:", message, cause || "");
    const hint =
      cause === "ECONNREFUSED"
        ? " Service not running or not listening on 0.0.0.0."
        : cause === "ETIMEDOUT" || err.name === "AbortError"
          ? " Request timed out. Open port 4000 on the VPS firewall and ensure spawn-agent is reachable from this machine."
          : "";
    const details = `Cannot reach ${url}: ${message}${hint}`;
    return NextResponse.json(
      { error: "Failed to proxy request", details },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const path = searchParams.get("path");

  if (!path) {
    return NextResponse.json(
      { error: "path parameter required" },
      { status: 400 },
    );
  }

  const authHeader = request.headers.get("authorization");
  const isSpawnAgentRoute =
    path.startsWith("/pairing/") ||
    path.startsWith("/whatsapp/") ||
    path.startsWith("/analytics/") ||
    path.startsWith("/spawn") ||
    path.startsWith("/stop") ||
    path.startsWith("/restart");
  const baseUrl = isSpawnAgentRoute ? SPAWN_AGENT_URL : API_URL;
  const url = `${baseUrl}${path}`;

  try {
    const body = await request.json();
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };

    if (authHeader) {
      headers["Authorization"] = authHeader;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const contentType = response.headers.get("content-type") ?? "";
    let data: unknown;
    try {
      data = contentType.includes("application/json")
        ? await response.json()
        : { error: await response.text() || "Non-JSON response" };
    } catch {
      data = { error: "Invalid response from upstream" };
    }

    if (!response.ok) {
      return NextResponse.json(
        typeof data === "object" && data !== null && "error" in data
          ? data
          : { error: "Upstream error", data },
        { status: response.status },
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    const err = error as Error & { cause?: { code?: string } };
    const message = err.message;
    const cause = err.cause?.code ?? (err.name === "AbortError" ? "ETIMEDOUT" : "");
    console.error("Proxy POST error:", message, cause || "");
    const hint =
      cause === "ECONNREFUSED"
        ? " Service not running or not listening on 0.0.0.0."
        : cause === "ETIMEDOUT" || err.name === "AbortError"
          ? " Request timed out. Open port 4000 on the VPS firewall and ensure spawn-agent is reachable from this machine."
          : "";
    const details = `Cannot reach ${url}: ${message}${hint}`;
    return NextResponse.json(
      { error: "Failed to proxy request", details },
      { status: 500 },
    );
  }
}
