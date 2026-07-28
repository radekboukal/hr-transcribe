import { describe, expect, it } from "vitest";
import { downloadArtifactBuffer } from "./downloadArtifact.js";
import type { ArtifactEntry } from "./registry.js";

describe("downloadArtifactBuffer", () => {
  it("tries next URL when first returns 404", async () => {
    const payload = Buffer.from("ok");

    let calls = 0;
    const fetchImpl = async (url: string | URL) => {
      calls++;
      const u = String(url);
      if (u.includes("mirror")) {
        return new Response(null, { status: 404 });
      }
      if (u.includes("upstream")) {
        return new Response(payload, { status: 200 });
      }
      return new Response(null, { status: 500 });
    };

    const entry: ArtifactEntry = {
      releaseTag: "t",
      asset: "a.zip",
      sha256: "REPLACE_AFTER_BUILD",
    };
    const buf = await downloadArtifactBuffer(
      ["https://mirror/x", "https://upstream/y"],
      entry,
      fetchImpl as typeof fetch
    );
    expect(buf.equals(payload)).toBe(true);
    expect(calls).toBe(2);
  });
});
