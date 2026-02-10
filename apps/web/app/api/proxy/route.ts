import { NextRequest, NextResponse } from "next/server";

const SPAWN_AGENT_URL =
  process.env.NEXT_PUBLIC_SPAWN_AGENT_URL || "http://localhost:3002";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const path = searchParams.get("path");

  if (!path) {
    return NextResponse.json(
      { error: "path parameter required" },
      { status: 400 },
    );
  }

  try {
    // Get authorization header from the request
    const authHeader = request.headers.get("authorization");

    // Determine if this should go to spawn-agent or main API
    const isSpawnAgentRoute =
      path.startsWith("/pairing/") ||
      path.startsWith("/whatsapp/") ||
      path.startsWith("/analytics/") ||
      path.startsWith("/logs/") ||
      path.startsWith("/status/") ||
      path.startsWith("/restart");

    const baseUrl = isSpawnAgentRoute ? SPAWN_AGENT_URL : API_URL;
    const url = `${baseUrl}${path}`;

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

    const response = await fetch(url, {
      method: "GET",
      headers,
    });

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
    const message = (error as Error).message;
    console.error("Proxy GET error:", message);
    return NextResponse.json(
      {
        error: "Failed to proxy request",
        details: message,
      },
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

  try {
    const authHeader = request.headers.get("authorization");
    const body = await request.json();

    // Determine if this should go to spawn-agent or main API
    const isSpawnAgentRoute =
      path.startsWith("/pairing/") ||
      path.startsWith("/whatsapp/") ||
      path.startsWith("/analytics/") ||
      path.startsWith("/spawn") ||
      path.startsWith("/stop") ||
      path.startsWith("/restart");

    const baseUrl = isSpawnAgentRoute ? SPAWN_AGENT_URL : API_URL;
    const url = `${baseUrl}${path}`;

    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };

    if (authHeader) {
      headers["Authorization"] = authHeader;
    }

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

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
    const message = (error as Error).message;
    console.error("Proxy POST error:", message);
    return NextResponse.json(
      { error: "Failed to proxy request", details: message },
      { status: 500 },
    );
  }
}
