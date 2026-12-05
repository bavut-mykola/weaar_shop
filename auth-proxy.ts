/// <reference types="node" />

async function proxy(request: Request) {
  const url = new URL(request.url);
  const headers = new Headers();
  for (const name of [
    "content-type",
    "content-encoding",
    "cookie",
    "origin",
    "x-guest-id",
    "access-control-request-method",
    "access-control-request-headers",
  ]) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  if (request.method === "POST") {
    const [{ createHmac }, { isIP }] = await Promise.all([
      import("node:crypto"),
      import("node:net"),
    ]);

    // Vercel sets this header at public ingress. Never forward the caller's chain.
    const ip = request.headers.get("x-forwarded-for");
    const secret = process.env.AUTH_RATE_LIMIT_PROXY_SECRET;
    if (!ip || !isIP(ip) || !secret) {
      return Response.json({ message: "Authentication temporarily unavailable" }, { status: 503 });
    }

    const timestamp = Date.now().toString();
    const signature = createHmac("sha256", secret)
      .update(`${url.pathname}\n${timestamp}\n${ip}`)
      .digest("hex");
    headers.set("x-wear-auth-client", `${timestamp} ${ip} ${signature}`);
  }

  try {
    const upstream = await fetch(
      `https://weaar-shop-1.onrender.com${url.pathname}${url.search}`,
      {
        method: request.method,
        headers,
        body: request.body ? await request.arrayBuffer() : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(30_000),
      },
    );

    const responseHeaders = new Headers({ "cache-control": "private, no-store" });
    for (const name of [
      "content-type",
      "location",
      "retry-after",
      "x-ratelimit-limit",
      "x-ratelimit-remaining",
      "x-ratelimit-reset",
      "access-control-allow-origin",
      "access-control-allow-credentials",
      "access-control-allow-methods",
      "access-control-allow-headers",
      "vary",
    ]) {
      const value = upstream.headers.get(name);
      if (value !== null) responseHeaders.set(name, value);
    }
    for (const cookie of upstream.headers.getSetCookie()) {
      responseHeaders.append("set-cookie", cookie);
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ message: "Authentication temporarily unavailable" }, { status: 503 });
  }
}

module.exports = proxy;
