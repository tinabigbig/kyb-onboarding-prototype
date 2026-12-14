// Inlines src/data.js and src/kyb.js into one self-contained page at dist/index.html.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const f of ['src/data.js', 'src/kyb.js']) {
  const tag = `<script src="${f}"></script>`;
  if (!html.includes(tag)) throw new Error('Missing script tag for ' + f);
  html = html.replace(tag, () => `<script>\n${fs.readFileSync(path.join(root, f), 'utf8')}\n</script>`);
}
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);
console.log('Wrote dist/index.html', html.length, 'bytes');
