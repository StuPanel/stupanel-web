/**
 * Puts files that are already compressed (photos) into one ZIP inside the browser, without squeezing them again.
 * The parts stay separate blobs, so a big ZIP does not have to fit in memory twice. Up to 4 GB and 65,000 files.
 */
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
  return t;
})();
export function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export class ZipStore {
  private readonly parts: BlobPart[] = [];
  private readonly index: Uint8Array[] = [];
  private at = 0;
  get size() { return this.at; }

  async add(name: string, blob: Blob, when = new Date()) {
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const n = new TextEncoder().encode(name);
    const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
    const date = (Math.max(0, when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
    const head = (sig: number, extra: number) => {
      const b = new Uint8Array(extra + 26 + n.length), v = new DataView(b.buffer);
      return { b, v, sig };
    };
    // The file's own header, then the file.
    const l = head(0x04034b50, 4);
    l.v.setUint32(0, l.sig, true); l.v.setUint16(4, 20, true); l.v.setUint16(6, 0x0800, true);
    l.v.setUint16(10, time, true); l.v.setUint16(12, date, true); l.v.setUint32(14, crc, true);
    l.v.setUint32(18, blob.size, true); l.v.setUint32(22, blob.size, true); l.v.setUint16(26, n.length, true);
    l.b.set(n, 30);
    // Its line in the list at the end.
    const c = head(0x02014b50, 20);
    c.v.setUint32(0, c.sig, true); c.v.setUint16(4, 20, true); c.v.setUint16(6, 20, true); c.v.setUint16(8, 0x0800, true);
    c.v.setUint16(12, time, true); c.v.setUint16(14, date, true); c.v.setUint32(16, crc, true);
    c.v.setUint32(20, blob.size, true); c.v.setUint32(24, blob.size, true); c.v.setUint16(28, n.length, true);
    c.v.setUint32(42, this.at, true); c.b.set(n, 46);
    this.parts.push(l.b, blob); this.index.push(c.b);
    this.at += l.b.length + blob.size;
  }

  done(): Blob {
    const size = this.index.reduce((s, b) => s + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, this.index.length, true); e.setUint16(10, this.index.length, true);
    e.setUint32(12, size, true); e.setUint32(16, this.at, true);
    return new Blob([...this.parts, ...(this.index as BlobPart[]), e.buffer as ArrayBuffer], { type: "application/zip" });
  }
}
