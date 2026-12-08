// Minimal ZIP reader: lists entries and inflates only the ones we need, using Blob slicing and
// the built-in DecompressionStream. No library, no upload; a multi-GB Takeout archive is never
// read whole. Handles ZIP64 archives.

const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const SIG_ZIP64_EOCD = 0x06064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const utf8 = new TextDecoder("utf-8");

async function view(blob, start, end) {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

export async function listZip(blob) {
  const tailLength = Math.min(blob.size, 22 + 65535);
  const tail = await view(blob, blob.size - tailLength, blob.size);
  let eocd = -1;
  for (let i = tailLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === SIG_EOCD) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("不是有效的 ZIP 檔");

  let count = tail.getUint16(eocd + 10, true);
  let cdSize = tail.getUint32(eocd + 12, true);
  let cdOffset = tail.getUint32(eocd + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const locator = eocd - 20;
    if (locator < 0 || tail.getUint32(locator, true) !== SIG_ZIP64_LOCATOR) throw new Error("ZIP64 格式不完整");
    const at = Number(tail.getBigUint64(locator + 8, true));
    const z = await view(blob, at, at + 56);
    if (z.getUint32(0, true) !== SIG_ZIP64_EOCD) throw new Error("ZIP64 結尾記錄損毀");
    count = Number(z.getBigUint64(32, true));
    cdSize = Number(z.getBigUint64(40, true));
    cdOffset = Number(z.getBigUint64(48, true));
  }

  const cd = await view(blob, cdOffset, cdOffset + cdSize);
  const entries = [];
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.byteLength; i++) {
    if (cd.getUint32(p, true) !== SIG_CENTRAL) throw new Error("ZIP 目錄損毀");
    const method = cd.getUint16(p + 10, true);
    let compSize = cd.getUint32(p + 20, true);
    let size = cd.getUint32(p + 24, true);
    const nameLength = cd.getUint16(p + 28, true);
    const extraLength = cd.getUint16(p + 30, true);
    const commentLength = cd.getUint16(p + 32, true);
    let offset = cd.getUint32(p + 42, true);
    const name = utf8.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLength));
    // the ZIP64 extra field carries the real value of every field stored as 0xffffffff
    let e = p + 46 + nameLength;
    const extraEnd = e + extraLength;
    while (e + 4 <= extraEnd) {
      const id = cd.getUint16(e, true);
      const length = cd.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff) { size = Number(cd.getBigUint64(q, true)); q += 8; }
        if (compSize === 0xffffffff) { compSize = Number(cd.getBigUint64(q, true)); q += 8; }
        if (offset === 0xffffffff) offset = Number(cd.getBigUint64(q, true));
      }
      e += 4 + length;
    }
    if (!name.endsWith("/")) entries.push({ name, method, compSize, size, offset });
    p = extraEnd + commentLength;
  }
  return entries;
}

export async function readEntry(blob, entry) {
  const local = await view(blob, entry.offset, entry.offset + 30);
  if (local.getUint32(0, true) !== SIG_LOCAL) throw new Error("ZIP 檔案項目損毀");
  const start = entry.offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  const data = blob.slice(start, start + entry.compSize);
  if (entry.method === 0) return data;
  if (entry.method === 8) {
    return new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
  }
  throw new Error(`不支援的壓縮方式（${entry.method}）`);
}

export const basename = (path) => path.split(/[\\/]/).pop();
