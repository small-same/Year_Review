import assert from "node:assert/strict";
import test from "node:test";
import zlib from "node:zlib";

import { basename, listZip, readEntry } from "../app/core/zip.js";

/** Writes a small ZIP (one stored entry, one deflated entry) the way any zip tool would. */
function makeZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, text, deflate } of files) {
    const nameBuf = Buffer.from(name, "utf8");
    const raw = Buffer.from(text, "utf8");
    const data = deflate ? zlib.deflateRawSync(raw) : raw;
    const crc = zlib.crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Blob([...locals, cd, end]);
}

test("lists and extracts stored and deflated entries", async () => {
  const history = JSON.stringify([{ header: "YouTube", title: "已觀看 影片" }]).repeat(50);
  const zip = makeZip([
    { name: "Takeout/YouTube 和 YouTube Music/記錄/watch-history.json", text: history, deflate: true },
    { name: "Takeout/封存檔案說明.html", text: "<html>說明</html>", deflate: false },
  ]);
  const entries = await listZip(zip);
  assert.deepEqual(entries.map((e) => basename(e.name)), ["watch-history.json", "封存檔案說明.html"]);
  assert.equal(await (await readEntry(zip, entries[0])).text(), history);
  assert.equal(await (await readEntry(zip, entries[1])).text(), "<html>說明</html>");
});

test("rejects files that are not zips", async () => {
  await assert.rejects(listZip(new Blob(["not a zip at all"])), /ZIP/);
});
