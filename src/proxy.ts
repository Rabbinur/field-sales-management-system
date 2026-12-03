import { NextRequest, NextResponse } from "next/server";
import { validateCsrfOrigin } from "@/lib/auth/csrf";
import {
  apiMutationRateLimiter,
  apiReadRateLimiter,
} from "@/lib/auth/rate-limiter";

const MAX_API_BODY_BYTES = 2 * 1024 * 1024; // 2 MB guard
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

export function proxy(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  if (!pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // 1. Global CSRF Origin/Referer protection for state-changing API requests
  if (MUTATING_METHODS.has(req.method) && !validateCsrfOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Cross-site request blocked.", code: "CSRF_BLOCKED" },
      { status: 403 }
    );
  }

  // 2. Bounded request body size guard
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_API_BODY_BYTES) {
      return NextResponse.json(
        { success: false, error: "Request payload too large.", code: "PAYLOAD_TOO_LARGE" },
        { status: 413 }
      );
    }
  }

  // 3. Global IP + route-group rate limiting (excluding test env)
  if (process.env.NODE_ENV !== "test") {
    const ip = getClientIp(req);
    const isMutation = MUTATING_METHODS.has(req.method);
    const limiter = isMutation ? apiMutationRateLimiter : apiReadRateLimiter;
    const key = `${ip}:${isMutation ? "mut" : "read"}:${pathname}`;
    const decision = limiter.check(key);

    if (!decision.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many requests. Please slow down and try again.",
          code: "RATE_LIMIT_EXCEEDED",
          retryAfterSeconds: decision.resetInSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(decision.resetInSeconds) },
        }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
