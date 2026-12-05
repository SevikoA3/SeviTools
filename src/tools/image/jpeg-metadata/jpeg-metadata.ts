const exifHeader = "Exif\0\0";
const xmpHeader = "http://ns.adobe.com/xap/1.0/\0";
const extendedXmpHeader = "http://ns.adobe.com/xmp/extension/\0";

function beginsWith(bytes: Uint8Array, header: string) {
  return (
    bytes.length >= header.length &&
    [...header].every(
      (character, index) => bytes[index] === character.charCodeAt(0),
    )
  );
}

function readExif(payload: Uint8Array) {
  const tiff = new DataView(
    payload.buffer,
    payload.byteOffset + 6,
    payload.length - 6,
  );
  if (tiff.byteLength < 8) return {};
  const byteOrder = tiff.getUint16(0);
  if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) return {};
  const little = byteOrder === 0x4949;
  const u16 = (offset: number) => tiff.getUint16(offset, little);
  const u32 = (offset: number) => tiff.getUint32(offset, little);
  if (u16(2) !== 42) return {};
  let orientation: number | undefined;
  let gps = false;
  const ifd = u32(4);
  if (ifd > tiff.byteLength - 2) return {};
  const entries = u16(ifd);
  for (let i = 0; i < entries; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry > tiff.byteLength - 12) break;
    const tag = u16(entry);
    if (tag === 0x8825) gps = true;
    if (tag === 0x0112 && u16(entry + 2) === 3 && u32(entry + 4) === 1) {
      const value = u16(entry + 8);
      if (value >= 1 && value <= 8) orientation = value;
    }
  }
  return { gps, orientation };
}

function orientationSegment(value: number) {
  return Uint8Array.of(
    0xff,
    0xe1,
    0,
    34,
    69,
    120,
    105,
    102,
    0,
    0, // EXIF APP1
    77,
    77,
    0,
    42,
    0,
    0,
    0,
    8, // Big-endian TIFF header
    0,
    1,
    1,
    18,
    0,
    3,
    0,
    0,
    0,
    1,
    0,
    value,
    0,
    0, // One orientation tag
    0,
    0,
    0,
    0,
  );
}

export async function inspectJpeg(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("Choose a JPEG image.");
  }
  const locations = new Set<string>();
  const parts: BlobPart[] = [file.slice(0, 2)];
  let cursor = 2;
  let copiedThrough = 2;
  let scans = 0;
  let inScan = false;
  let hasExif = false;
  let hasXmp = false;
  let hasGps = false;
  let orientation: number | undefined;

  while (cursor < bytes.length) {
    const start = inScan ? bytes.indexOf(0xff, cursor) : cursor;
    if (start < 0 || bytes[start] !== 0xff) break;
    cursor = start + 1;
    while (bytes[cursor] === 0xff) cursor++;
    const marker: number = bytes[cursor++];
    if (inScan && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7)))
      continue;
    if (marker === 0xd9 && scans > 0) {
      parts.push(file.slice(copiedThrough, cursor));
      if (orientation !== undefined) {
        // The original EXIF block may contain GPS and thumbnails. Keep only orientation.
        parts.splice(1, 0, orientationSegment(orientation));
      }
      return {
        hasExif,
        hasGps,
        hasXmp,
        locations: [...locations],
        cleaned: new Blob(parts, { type: "image/jpeg" }),
      };
    }
    if (cursor + 1 >= bytes.length) break;
    const length = (bytes[cursor] << 8) | bytes[cursor + 1];
    const end = cursor + length;
    if (length < 2 || end > bytes.length) break;
    if (marker === 0xe1) {
      const payload = bytes.subarray(cursor + 2, end);
      const exif = beginsWith(payload, exifHeader);
      const xmp =
        beginsWith(payload, xmpHeader) ||
        beginsWith(payload, extendedXmpHeader);
      if (exif || xmp) {
        if (exif) {
          hasExif = true;
          const data = readExif(payload);
          orientation ??= data.orientation;
          hasGps ||= Boolean(data.gps);
        } else {
          hasXmp = true;
          const xml = new TextDecoder().decode(payload);
          for (const value of xml.matchAll(
            /\b(?:GPSLatitude|GPSLongitude|GPSAltitude|GPSDestLatitude|GPSDestLongitude|LocationShown|LocationCreated|Sublocation|City|CountryName)\b/g,
          ))
            locations.add(value[0]);
        }
        parts.push(file.slice(copiedThrough, start));
        copiedThrough = end;
      }
    }
    if (marker === 0xda) scans++;
    inScan = marker === 0xda;
    cursor = end;
  }
  throw new Error("This JPEG is incomplete or has an invalid segment.");
}
