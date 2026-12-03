import { readFile, writeFile, mkdir, copyFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const extension = path.join(root, 'chrome-extension');
const output = path.join(root, 'build/chrome-extension');
const unpacked = path.join(output, 'unpacked');
const manifest = JSON.parse(await readFile(path.join(extension, 'manifest.json'), 'utf8'));
const files = ['manifest.json', 'popup.html', 'popup.css', 'popup.mjs', 'reader.mjs', 'matcher.mjs', 'privacy.html', ...[16, 32, 48, 128].map(size => `icons/${size}.png`)];

await mkdir(path.join(extension, 'icons'), { recursive: true });
for (const size of [16, 32, 48, 128]) {
  await sharp(path.join(root, 'app/icon.png')).resize(size, size).png().toFile(path.join(extension, `icons/${size}.png`));
}
await mkdir(unpacked, { recursive: true });
// Refuse to reuse an output directory containing anything outside the allowlist.
// No recursive deletion and no stale runtime files can silently enter the package.
for (const entry of await readdir(unpacked, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const relative = path.relative(unpacked, path.join(entry.parentPath, entry.name)).split(path.sep).join('/');
  if (!files.includes(relative)) throw new Error(`Unexpected file in unpacked output: ${relative}. Use a clean output directory.`);
}

// Small dependency-free ZIP writer (stored entries), CRC-32 and standard headers.
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const local = [], central = [];
let offset = 0;
for (const file of files) {
  const data = await readFile(path.join(extension, file));
  const name = Buffer.from(file);
  const crc = crc32(data);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0x21, 12); // DOS date: 1980-01-01, deterministic archive.
  header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(name.length, 26);
  const directory = Buffer.alloc(46);
  directory.writeUInt32LE(0x02014b50, 0); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6);
  directory.writeUInt16LE(0x21, 14); directory.writeUInt32LE(crc, 16); directory.writeUInt32LE(data.length, 20); directory.writeUInt32LE(data.length, 24);
  directory.writeUInt16LE(name.length, 28); directory.writeUInt32LE(offset, 42);
  local.push(header, name, data); central.push(directory, name);
  offset += header.length + name.length + data.length;
  await mkdir(path.dirname(path.join(unpacked, file)), { recursive: true });
  await copyFile(path.join(extension, file), path.join(unpacked, file));
}
const directory = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
const archive = path.join(output, `cvfixaren-jobbmatchning-${manifest.version}.zip`);
await writeFile(archive, Buffer.concat([...local, directory, end]));
const policy = (await readFile(path.join(extension, 'privacy.html'), 'utf8')).replace('href="popup.css"', 'href="/chrome-extension-privacy.css"');
await writeFile(path.join(root, 'public/chrome-extension-privacy.html'), policy);
await copyFile(path.join(extension, 'popup.css'), path.join(root, 'public/chrome-extension-privacy.css'));
console.log(`Packaged ${files.length} runtime files: ${archive}`);
console.log(`Load unpacked: ${unpacked}`);
console.log('Privacy page prepared in public/chrome-extension-privacy.html (deployment required).');
