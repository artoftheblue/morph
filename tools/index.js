const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const Morph = require(path.join(__dirname, '..', 'engine.js'));

const root = path.join(__dirname, '..');
Morph.load(fs.readFileSync(path.join(root, 'words.txt'), 'utf8'));
const file = zlib.gzipSync(Morph.pack(), { level: 9 });
fs.writeFileSync(path.join(root, 'index.gz'), file);
console.log({ mb: +(file.length / 1e6).toFixed(2) });
