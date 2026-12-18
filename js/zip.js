/* Minimal ZIP reader/writer (no dependencies).
   Reading supports "stored" and "deflate" entries (uses the browser's DecompressionStream).
   Writing produces an uncompressed ("stored") zip with UTF-8 file names. */
(function () {
  'use strict';

  const u16 = (v, o) => v.getUint16(o, true);
  const u32 = (v, o) => v.getUint32(o, true);

  function decodeText(bytes) {
    if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
    if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) return new TextDecoder('utf-8').decode(bytes.subarray(3));
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('This browser cannot open zip files. Unzip it first and import the .txt files.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function readZip(buffer) {
    const v = new DataView(buffer);
    const b = new Uint8Array(buffer);
    let eocd = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
      if (u32(v, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Not a valid zip file');
    const count = u16(v, eocd + 10);
    let p = u32(v, eocd + 16);
    const out = [];
    for (let k = 0; k < count; k++) {
      if (u32(v, p) !== 0x02014b50) break;
      const method = u16(v, p + 10);
      const csize = u32(v, p + 20);
      const nlen = u16(v, p + 28), elen = u16(v, p + 30), clen = u16(v, p + 32);
      const lho = u32(v, p + 42);
      const name = decodeText(b.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + elen + clen;
      if (name.endsWith('/')) continue;
      const base = name.split('/').pop();
      if (name.startsWith('__MACOSX/') || base.startsWith('._') || base === '.DS_Store') continue;
      const start = lho + 30 + u16(v, lho + 26) + u16(v, lho + 28);
      const raw = b.subarray(start, start + csize);
      let data;
      if (method === 0) data = raw.slice();
      else if (method === 8) data = await inflateRaw(raw);
      else continue;
      out.push({ name, data });
    }
    return out;
  }

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function writeZip(files) {
    const enc = new TextEncoder();
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(lh.buffer, name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, time, true);
      ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(ch.buffer, name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((s, x) => s + (x.byteLength || x.length), 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
  }

  /* 1.4.3: large zips (a schedule with its videos). writeZipBlob takes Blobs as well as text and bytes, works the CRC
     out a piece at a time and puts the Blobs themselves into the zip, so a video is never copied into memory whole.
     openZip reads only the zip's directory; each entry's data is read when it is asked for (blob(): stored entries
     as a slice of the file, no copy). Both: "stored" zips up to 4 GB (no ZIP64). */
  async function crcBlob(blob, progress) {
    let c = 0xFFFFFFFF;
    const STEP = 8 * 1048576;
    for (let off = 0; off < blob.size; off += STEP) {
      const b = new Uint8Array(await blob.slice(off, Math.min(blob.size, off + STEP)).arrayBuffer());
      for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
      if (progress) progress(Math.min(blob.size, off + STEP));
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  async function writeZipBlob(files, progress) {
    const enc = new TextEncoder();
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = [];
    const total = files.reduce((n, f) => n + (f.data instanceof Blob ? f.data.size : 0), 0);
    let offset = 0, done = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const size = data instanceof Blob ? data.size : data.length;
      const crc = data instanceof Blob ? await crcBlob(data, n => { if (progress) progress(done + n, total); }) : crc32(data);
      if (data instanceof Blob) done += size;
      if (offset + size + 30 + name.length > 0xFFFFFFFF) throw new Error('Too large for one zip file (4 GB at most)');
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(lh.buffer, name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, time, true);
      ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true);
      ch.setUint32(24, size, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(ch.buffer, name);
      offset += 30 + name.length + size;
    }
    const cdSize = central.reduce((n, x) => n + (x.byteLength || x.length), 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
  }
  /* 1.5.0: a zip written out a piece at a time, for one too large to hold in memory (a library with its videos, saved
     to Downloads by the desktop app). entries: [{ name, read() → Blob or null }]; each is read when its turn comes and
     let go again, so one file at a time is in memory. write(bytes) is awaited for every piece (8 MB at most).
     Returns how many files went in. "Stored", up to 4 GB, as writeZipBlob. */
  async function streamZip(entries, write, progress) {
    const enc = new TextEncoder();
    const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const central = [], STEP = 8 * 1048576;
    let offset = 0, count = 0, k = 0;
    for (const e of entries) {
      if (progress) progress(k++, entries.length);
      const data = await e.read();
      if (!data) continue;
      const name = enc.encode(e.name), size = data.size;
      if (offset + size + 30 + name.length > 0xFFFFFFFF) throw new Error('Too large for one zip file (4 GB at most)');
      const crc = await crcBlob(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      const head = new Uint8Array(30 + name.length); head.set(new Uint8Array(lh.buffer), 0); head.set(name, 30);
      await write(head);
      for (let off = 0; off < size; off += STEP) await write(new Uint8Array(await data.slice(off, Math.min(size, off + STEP)).arrayBuffer()));
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, time, true);
      ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true);
      ch.setUint32(24, size, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + size; count++;
    }
    if (count > 0xFFFF) throw new Error('Too many files for one zip file');
    const cdSize = central.reduce((n, x) => n + x.length, 0);
    const tail = new Uint8Array(cdSize + 22);
    let p = 0; central.forEach(x => { tail.set(x, p); p += x.length; });
    const end = new DataView(tail.buffer, cdSize, 22);
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, count, true); end.setUint16(10, count, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    await write(tail);
    if (progress) progress(entries.length, entries.length);
    return count;
  }
  async function openZip(blob) {
    const tailLen = Math.min(blob.size, 65557);
    const tail = new Uint8Array(await blob.slice(blob.size - tailLen).arrayBuffer());
    const tv = new DataView(tail.buffer);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (u32(tv, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Not a valid zip file');
    const count = u16(tv, eocd + 10), cdSize = u32(tv, eocd + 12), cdOff = u32(tv, eocd + 16);
    if (cdOff + cdSize > blob.size) throw new Error('Not a valid zip file');
    const cd = new Uint8Array(await blob.slice(cdOff, cdOff + cdSize).arrayBuffer()), v = new DataView(cd.buffer);
    const out = [];
    let p = 0;
    for (let k = 0; k < count && p + 46 <= cd.length; k++) {
      if (u32(v, p) !== 0x02014b50) break;
      const method = u16(v, p + 10), csize = u32(v, p + 20), usize = u32(v, p + 24);
      const nlen = u16(v, p + 28), elen = u16(v, p + 30), clen = u16(v, p + 32), lho = u32(v, p + 42);
      const name = decodeText(cd.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + elen + clen;
      if (name.endsWith('/')) continue;
      const base = name.split('/').pop();
      if (name.startsWith('__MACOSX/') || base.startsWith('._') || base === '.DS_Store') continue;
      let start = -1;
      const where = async () => {
        if (start < 0) {
          const h = new DataView(await blob.slice(lho, lho + 30).arrayBuffer());
          if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw new Error('The zip file is damaged');
          start = lho + 30 + h.getUint16(26, true) + h.getUint16(28, true);
        }
        return start;
      };
      out.push({
        name, size: usize, method,
        async blob(type) {
          const st = await where();
          if (method === 0) return blob.slice(st, st + csize, type || '');
          return new Blob([await this.bytes()], { type: type || '' });
        },
        async bytes() {
          const st = await where();
          const raw = new Uint8Array(await blob.slice(st, st + csize).arrayBuffer());
          if (method === 0) return raw;
          if (method === 8) return inflateRaw(raw);
          throw new Error('This zip file uses a kind of packing WorshipLink can\u2019t open');
        }
      });
    }
    return out;
  }

  window.CMZip = { readZip, writeZip, decodeText, writeZipBlob, openZip, streamZip };
})();
