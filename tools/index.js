const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const Morph = require(path.join(__dirname, '..', 'engine.js'));

const root = path.join(__dirname, '..');
Morph.load(fs.readFileSync(path.join(root, 'words.txt'), 'utf8'));
for (const [name, on] of [['index.gz', true], ['index-plain.gz', false]]) {
  Morph.deepen(on);
  const file = zlib.gzipSync(Morph.pack(), { level: 9 });
  fs.writeFileSync(path.join(root, name), file);
  console.log({ name, mb: +(file.length / 1e6).toFixed(2) });
}
