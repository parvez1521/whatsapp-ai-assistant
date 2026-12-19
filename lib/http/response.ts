import { NextResponse } from "next/server";

function withRequestIdHeader(init: ResponseInit | undefined, requestId?: string): ResponseInit | undefined {
  if (!requestId) return init;
  const headers = new Headers(init?.headers);
  headers.set("x-request-id", requestId);
  return { ...init, headers };
}

export function jsonOk<T>(data: T, init?: ResponseInit, requestId?: string) {
  return NextResponse.json(data, withRequestIdHeader(init, requestId));
}

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>, requestId?: string) {
  return NextResponse.json(
    {
      error: message,
      ...(requestId ? { requestId } : {}),
      ...extra,
    },
    withRequestIdHeader({ status }, requestId),
  );
}
