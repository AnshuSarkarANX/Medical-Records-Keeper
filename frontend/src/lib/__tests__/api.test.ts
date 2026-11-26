import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiFetch } from "@/lib/api";

describe("apiFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sets JSON headers and includes credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await apiFetch("/api/v1/test", {
      method: "POST",
      body: JSON.stringify({ value: 1 }),
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/test");
    expect(init.credentials).toBe("include");
    expect(init.headers.get("Content-Type")).toBe("application/json");
  });

  it("throws ApiError with status and code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ detail: "Already in use", code: "email_in_use" }),
      }),
    );

    await expect(apiFetch("/api/v1/test")).rejects.toMatchObject({
      status: 409,
      code: "email_in_use",
      message: "Already in use",
    });
  });

  it("uses ApiError class", () => {
    const error = new ApiError("bad", 400, "bad_request");
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(400);
  });
});
