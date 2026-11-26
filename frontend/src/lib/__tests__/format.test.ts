import { describe, expect, it } from "vitest";

import { formatTime } from "@/lib/format";

describe("formatTime", () => {
  it("shows only hour and minute", () => {
    const formatted = formatTime("2026-11-24T09:05:00Z");
    expect(formatted).toMatch(/^\d{1,2}:\d{2}/);
    expect(formatted).not.toContain("2026");
  });

  it("returns a dash for missing values", () => {
    expect(formatTime(null)).toBe("—");
    expect(formatTime(undefined)).toBe("—");
  });
});
