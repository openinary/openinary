import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeProjectConfig } from "../lib/project.js";
import { runReset } from "./reset.js";

vi.mock("../lib/docker.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/docker.js")>()),
  preflight: vi.fn(async () => {}),
  compose: vi.fn(async () => {}),
  waitForHealthy: vi.fn(async () => {}),
  composeLogs: vi.fn(async () => "api-1  | API Key: sk_fresh_key"),
}));

let tmpDir: string;
let output: string;

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "openinary-cli-reset-"));
  output = "";
  const capture = (...args: unknown[]) => {
    output += `${args.join(" ")}\n`;
  };
  vi.spyOn(console, "log").mockImplementation(capture);
  vi.spyOn(console, "warn").mockImplementation(capture);
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output += String(chunk);
    return true;
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(tmpDir);
});

it("prints the new API key after resetting an API-only project, with no /setup hint", async () => {
  await writeProjectConfig(tmpDir, {
    name: "api-project",
    version: "v0.10.0",
    mode: "api",
    cliVersion: "0.1.0",
    createdAt: new Date().toISOString(),
  });

  await runReset({ force: true, cwd: tmpDir });

  expect(output).toContain("sk_fresh_key");
  expect(output).not.toContain("/setup");
});
