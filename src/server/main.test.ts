import { describe, expect, it } from "vitest";
import { createServer } from "node:net";
import { startServer, BIND_HOSTNAME, DEFAULT_PORT } from "./main.ts";

describe("main", () => {
  it("綁的位址寫死 127.0.0.1，預設埠 4870", () => {
    expect(BIND_HOSTNAME).toBe("127.0.0.1");
    expect(DEFAULT_PORT).toBe(4870);
  });

  it("綁不上時 reject，不退回別的埠", async () => {
    const blocker = createServer();
    await new Promise<void>((r) => blocker.listen(0, "127.0.0.1", r));
    const port = (blocker.address() as { port: number }).port;
    await expect(
      startServer({ port, repo: "a/b", source: "seed", hasCredential: () => false, webRoot: "/x" }),
    ).rejects.toThrow();
    blocker.close();
  });

  it("綁上時只聽 127.0.0.1", async () => {
    const s = await startServer({ port: 0, repo: "a/b", source: "seed", hasCredential: () => false, webRoot: "/x" });
    expect(s.address.address).toBe("127.0.0.1");
    s.close();
  });
});
