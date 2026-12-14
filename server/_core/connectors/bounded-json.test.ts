import { describe, expect, it } from "vitest";
import { readJsonResponse, readTextExcerpt } from "./bounded-json";

describe("readJsonResponse byte limits", () => {
  it("parses a response within the configured limit", async () => {
    const response = new Response('{"ok":true}');
    await expect(readJsonResponse(response, 32)).resolves.toEqual({ ok: true });
  });

  it("rejects an oversized Content-Length before reading the body", async () => {
    const response = new Response('{"ok":true}', {
      headers: { "content-length": "100" },
    });
    await expect(readJsonResponse(response, 32)).rejects.toThrow(
      "Provider response exceeds 32 bytes"
    );
  });

  it("rejects an oversized streamed body even when Content-Length is absent", async () => {
    const response = new Response("x".repeat(100));
    await expect(readJsonResponse(response, 32)).rejects.toThrow(
      "Provider response exceeds 32 bytes"
    );
  });

  it("reads only the configured error-text excerpt and cancels the rest", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("12345678"));
        controller.enqueue(new TextEncoder().encode("more body data"));
      },
      cancel() {
        cancelled = true;
      },
    });
    const excerpt = await readTextExcerpt(new Response(body), 4);
    expect(excerpt).toBe("1234");
    expect(cancelled).toBe(true);
  });
});
