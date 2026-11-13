import { it, expect } from "vitest";
import { mkdtemp, mkdir, writeFile, readFile, cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

it("offline fingerprint follows bytes and runtime, includes licenses on the first build, and is deterministic", async () => {
  const repo = process.cwd(),
    root = await mkdtemp(path.join(tmpdir(), "sevitools-sw-"));
  try {
    for (const name of ["scripts", "public", "dist"])
      await mkdir(path.join(root, name));
    await cp(
      path.join(repo, "scripts/build-sw.mjs"),
      path.join(root, "scripts/build-sw.mjs"),
    );
    await cp(
      path.join(repo, "public/sw-runtime.js"),
      path.join(root, "public/sw-runtime.js"),
    );
    await cp(
      path.join(repo, "public/_redirects"),
      path.join(root, "public/_redirects"),
    );
    await cp(
      path.join(repo, "public/licenses"),
      path.join(root, "public/licenses"),
      { recursive: true },
    );
    await cp(
      path.join(repo, "THIRD_PARTY_NOTICES.md"),
      path.join(root, "THIRD_PARTY_NOTICES.md"),
    );
    await mkdir(path.join(root, "public/models/mirage"), { recursive: true });
    await writeFile(path.join(root, "public/icon.svg"), "local icon");
    await writeFile(
      path.join(root, "public/models/mirage/README.md"),
      "model attribution",
    );
    await writeFile(
      path.join(root, "public/models/mirage/LICENSE"),
      "model license",
    );
    await writeFile(
      path.join(root, "public/models/mirage/mirage.cact"),
      "downloaded weights",
    );
    await writeFile(
      path.join(root, "public/models/mirage/cactus.js"),
      "downloaded runtime",
    );
    for (const name of [
      "react",
      "react-dom",
      "lucide-react",
      "mediabunny",
      "@mediabunny/aac-encoder",
      "idb-keyval",
      "@fontsource/space-grotesk",
      "@fontsource/ibm-plex-sans",
      "@fontsource/ibm-plex-mono",
    ]) {
      await mkdir(path.join(root, "node_modules", name), { recursive: true });
      await writeFile(
        path.join(root, "node_modules", name, "LICENSE"),
        "fixture license",
      );
    }
    await mkdir(
      path.join(root, "node_modules/@mediabunny/aac-encoder/licenses/ffmpeg"),
      { recursive: true },
    );
    await writeFile(
      path.join(
        root,
        "node_modules/@mediabunny/aac-encoder/licenses/ffmpeg/COPYING.LGPLv2.1",
      ),
      "FFmpeg AAC encoder license fixture",
    );
    await writeFile(path.join(root, "dist/index.html"), "first");
    await mkdir(path.join(root, "dist/models/mirage"), { recursive: true });
    await writeFile(
      path.join(root, "dist/models/mirage/mirage.cact"),
      "optional model",
    );
    const build = async () => {
      execFileSync(
        process.execPath,
        [path.join(root, "scripts/build-sw.mjs")],
        { cwd: root },
      );
      return readFile(path.join(root, "dist/sw.js"), "utf8");
    };
    const first = await build();
    expect(first).toContain("./licenses/signalsmith-stretch.txt");
    expect(
      await readFile(
        path.join(root, "dist/licenses/signalsmith-stretch.txt"),
        "utf8",
      ),
    ).toContain("Copyright (c) 2022 Geraint Luff");
    const redirects = (
      await readFile(path.join(root, "dist/_redirects"), "utf8")
    )
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => line.split(/\s+/));
    expect(redirects).toHaveLength(2);
    for (const scheme of ["http", "https"]) {
      const rule = redirects.find(
        ([from]) => from === `${scheme}://sevitools.netlify.app/*`,
      );
      expect(rule).toEqual([
        `${scheme}://sevitools.netlify.app/*`,
        "https://tools.seviko.my.id/:splat",
        "301!",
      ]);
    }
    // Netlify consumes _redirects rather than serving it as a cacheable asset.
    expect(first).not.toContain("./_redirects");
    expect(await readFile(path.join(root, "dist/icon.svg"), "utf8")).toBe(
      "local icon",
    );
    expect(
      await readFile(path.join(root, "dist/models/mirage/README.md"), "utf8"),
    ).toBe("model attribution");
    expect(
      await readFile(path.join(root, "dist/models/mirage/LICENSE"), "utf8"),
    ).toBe("model license");
    await expect(
      readFile(path.join(root, "dist/models/mirage/cactus.js")),
    ).rejects.toThrow();
    await expect(
      readFile(path.join(root, "dist/models/mirage/mirage.cact")),
    ).rejects.toThrow();
    expect(first).toContain("./licenses/react.txt");
    expect(first).toContain(
      "./licenses/@mediabunny-aac-encoder-ffmpeg-LGPLv2.1.txt",
    );
    expect(
      await readFile(
        path.join(
          root,
          "dist/licenses/@mediabunny-aac-encoder-ffmpeg-LGPLv2.1.txt",
        ),
        "utf8",
      ),
    ).toBe("FFmpeg AAC encoder license fixture");
    expect(first).toContain("./THIRD_PARTY_NOTICES.md");
    expect(first).not.toContain("./models/mirage/mirage.cact");
    expect(await build()).toBe(first);
    const cache = (text: string) => text.match(/sevitools-shell-[a-f0-9]+/)![0];
    await writeFile(path.join(root, "dist/index.html"), "other");
    const second = await build();
    expect(cache(second)).not.toBe(cache(first));
    await writeFile(
      path.join(root, "public/sw-runtime.js"),
      (await readFile(path.join(root, "public/sw-runtime.js"), "utf8")) +
        "\n// runtime update\n",
    );
    expect(cache(await build())).not.toBe(cache(second));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
