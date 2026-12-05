export function canShareFile(blob: Blob, name: string) {
  if (!navigator.share || !navigator.canShare || typeof File === "undefined")
    return false;
  return navigator.canShare({
    files: [new File([blob], name, { type: blob.type })],
  });
}

export async function shareFile(blob: Blob, name: string) {
  if (!canShareFile(blob, name))
    throw new Error("File sharing is unavailable in this browser.");
  await navigator.share({
    title: name,
    files: [new File([blob], name, { type: blob.type })],
  });
}
