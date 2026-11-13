import {
  readdir,
  writeFile,
  copyFile,
  cp,
  rm,
  mkdir,
  readFile,
} from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
async function files(dir) {
  const result = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) result.push(...(await files(p)));
    else result.push(p);
  }
  return result;
}
await mkdir("dist/licenses", { recursive: true });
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
  const dir = path.join("node_modules", name);
  const names = await readdir(dir);
  const license = names.find((n) => /^license(?:\.txt|\.md)?$/i.test(n));
  if (license)
    await copyFile(
      path.join(dir, license),
      path.join("dist/licenses", name.replaceAll("/", "-") + ".txt"),
    );
}
await copyFile(
  "node_modules/@mediabunny/aac-encoder/licenses/ffmpeg/COPYING.LGPLv2.1",
  "dist/licenses/@mediabunny-aac-encoder-ffmpeg-LGPLv2.1.txt",
);
await copyFile("THIRD_PARTY_NOTICES.md", "dist/THIRD_PARTY_NOTICES.md");
// Keep local research downloads out of deploys, even when they exist in public/.
await rm("dist/models", { recursive: true, force: true });
await cp("public", "dist", {
  recursive: true,
  filter(source) {
    const parts = path.relative("public", source).split(path.sep);
    if (parts[0] !== "models" || parts.length === 1) return true;
    if (!["mirage", "selfie", "birefnet", "gtcrn"].includes(parts[1]))
      return false;
    return (
      parts.length === 2 ||
      /README\.md$|LICENSE$|NOTICE|COPYING/i.test(parts.at(-1))
    );
  },
});
const assets = (await files("dist"))
  .filter(
    (p) => !["sw.js", "sw-runtime.js", "_redirects"].includes(path.basename(p)),
  )
  .map((p) => "./" + path.relative("dist", p))
  .filter((p) => !p.startsWith("./models/"))
  .sort();
const runtime = await readFile("public/sw-runtime.js", "utf8");
const fingerprint = crypto.createHash("sha256").update(runtime);
for (const asset of assets) {
  const bytes = await readFile(path.join("dist", asset));
  fingerprint.update(JSON.stringify([asset, bytes.length])).update(bytes);
}
const hash = fingerprint.digest("hex").slice(0, 12);
await writeFile(
  "dist/sw.js",
  `const CACHE='sevitools-shell-${hash}';const FILES=${JSON.stringify(assets)};\n` +
    runtime,
);
console.log(
  `Offline shell: ${assets.length} assets, ${CACHEName(hash)}. Third-party license texts copied.`,
);
function CACHEName(h) {
  return "sevitools-shell-" + h;
}
