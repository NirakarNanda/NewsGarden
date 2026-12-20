import { describe, expect, it } from "vitest";

import { isSafePublicUrl } from "../../src/engine/utils/urlGuard.js";

describe("isSafePublicUrl", () => {
  it("allows public http(s) URLs", () => {
    expect(isSafePublicUrl("https://example.com/story")).toBe(true);
    expect(isSafePublicUrl("http://news.example.co.uk/a?b=1")).toBe(true);
    expect(isSafePublicUrl("https://8.8.8.8/x")).toBe(true);
  });

  it("blocks non-http schemes", () => {
    expect(isSafePublicUrl("javascript:alert(1)")).toBe(false);
    expect(isSafePublicUrl("data:text/html;base64,SGVsbG8=")).toBe(false);
    expect(isSafePublicUrl("file:///etc/passwd")).toBe(false);
    expect(isSafePublicUrl("not a url")).toBe(false);
  });

  it("blocks localhost and private/link-local hosts", () => {
    expect(isSafePublicUrl("http://localhost:4000/api/health")).toBe(false);
    expect(isSafePublicUrl("http://127.0.0.1/admin")).toBe(false);
    expect(isSafePublicUrl("http://10.0.0.5/")).toBe(false);
    expect(isSafePublicUrl("http://172.16.1.1/")).toBe(false);
    expect(isSafePublicUrl("http://192.168.1.1/")).toBe(false);
    expect(isSafePublicUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isSafePublicUrl("http://metadata.google.internal/")).toBe(false);
    expect(isSafePublicUrl("http://[::1]/")).toBe(false);
  });
});
