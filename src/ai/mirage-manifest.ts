export const MIRAGE_CACHE = "sevitools-model-mirage-3d03cee8-4.0.0";
export const MIRAGE_FILES = [
  {
    name: "cactus.js",
    url: "https://huggingface.co/Cactus-Compute/cactus/resolve/1a028f5a3972b67dd8d8752f882113d475e7ec4c/releases/4.0.0/wasm/cactus.js",
    bytes: 63150,
    sha256: "bb61bcf0c48712bfb9cd0ade8f0748889dfde9944ac308220f42afbc605f82bc",
  },
  {
    name: "cactus.wasm",
    url: "https://huggingface.co/Cactus-Compute/cactus/resolve/1a028f5a3972b67dd8d8752f882113d475e7ec4c/releases/4.0.0/wasm/cactus.wasm",
    bytes: 1241703,
    sha256: "4198b30795ded7739fe6c9e80bf26d5a844767c081574d40c8dc0487cde8b4b6",
  },
  {
    name: "mirage.cact",
    url: "https://huggingface.co/Cactus-Compute/mirage/resolve/3d03cee88c0acbe4e71b94b567ab14e6e55f40c9/mirage.cact",
    bytes: 21611043,
    sha256: "4249a0f7515272ff76b9414bec17d7e7daf84b15b66c7fb4f17fce1e66f9f237",
  },
] as const;
export const MIRAGE_BYTES = MIRAGE_FILES.reduce(
  (total, file) => total + file.bytes,
  0,
);
