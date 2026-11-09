import { afterEach, expect, it, vi } from "vitest";
import { createServer, type ViteDevServer } from "vite";
import { mkdtemp, writeFile, appendFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

let server: ViteDevServer | undefined;
let root: string | undefined;
afterEach(async () => {
  await server?.close();
  if (root) await rm(root, { recursive: true, force: true });
});

it("does not hot-update consumers with a partial module while a file save is still in progress", async () => {
  root = await mkdtemp(path.join(tmpdir(), "sevitools-dev-test-"));
  await symlink(
    path.resolve("node_modules"),
    path.join(root, "node_modules"),
    "dir",
  );
  const modulePath = path.join(root, "Timeline.ts");
  await writeFile(
    modulePath,
    "export const Waveform = 1;\nexport const Timeline = 1;\n",
  );
  const observed: string[] = [];
  server = await createServer({
    configFile: path.resolve("vite.config.ts"),
    root,
    cacheDir: path.join(root, ".vite"),
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { port: 0, host: "127.0.0.1" },
    plugins: [
      {
        name: "record-real-hmr-input",
        async handleHotUpdate(ctx) {
          if (ctx.file === modulePath) observed.push(await ctx.read());
        },
      },
    ],
  });
  await server.listen();
  await server.transformRequest("/Timeline.ts");
  await writeFile(modulePath, "export const Waveform = 2;\n");
  // Reproduce an editor/tool saving a module in chunks, without modifying app source.
  await new Promise((resolve) => setTimeout(resolve, 60));
  await appendFile(modulePath, "export const Timeline = 2;\n");
  await vi.waitFor(() => expect(observed.length).toBeGreaterThan(0));
  expect(
    observed.every((source) => source.includes("export const Timeline = 2;")),
  ).toBe(true);
}, 15000);
