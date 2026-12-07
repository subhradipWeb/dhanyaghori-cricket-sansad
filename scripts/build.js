// বিল্ড স্ক্রিপ্ট (কোনো বাইরের প্যাকেজ লাগে না): index.html ছোট করে dist/ ফোল্ডারে রাখে
// এবং ছবি, ভিডিও ও নোটিফিকেশন ফাইল কপি করে। Netlify এটি চালায়।
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist');

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

function minifyJs(js) {
  // শুধু নিজের লাইনের মন্তব্য সরানো হয়; স্ট্রিং ও কোড অপরিবর্তিত থাকে
  return js
    .split('\n')
    .filter(line => !/^\s*\/\//.test(line))
    .join('\n')
    .replace(/^\s*\/\*[\s\S]*?\*\/\s*$/gm, '')
    .replace(/^[ \t]+/gm, '')
    .replace(/\n{2,}/g, '\n');
}

function minifyHtml(html) {
  const parts = [];
  const re = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi;
  let last = 0, m;
  while ((m = re.exec(html))) {
    parts.push({ text: html.slice(last, m.index), raw: false });
    const block = m[0];
    const open = block.match(/^<(script|style)\b[^>]*>/i)[0];
    const name = m[1].toLowerCase();
    const inner = block.slice(open.length, block.length - (`</${name}>`).length);
    const body = name === 'style' ? minifyCss(inner) : minifyJs(inner);
    parts.push({ text: open + body + `</${name}>`, raw: true });
    last = m.index + block.length;
  }
  parts.push({ text: html.slice(last), raw: false });
  return parts.map(p => p.raw ? p.text : p.text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[ \t]+/gm, '')
    .replace(/\n\s*\n/g, '\n')).join('');
}

function copyDir(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    const s = path.join(src, f), d = path.join(dst, f);
    if (fs.statSync(s).isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}

function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  const src = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const min = minifyHtml(src);
  fs.writeFileSync(path.join(OUT, 'index.html'), min);

  copyDir(path.join(ROOT, 'img'), path.join(OUT, 'img'));
  copyDir(path.join(ROOT, 'videos'), path.join(OUT, 'videos'));
  if (fs.existsSync(path.join(ROOT, 'notifications.json'))) {
    fs.copyFileSync(path.join(ROOT, 'notifications.json'), path.join(OUT, 'notifications.json'));
  }

  // ক্যাশ নিয়ম: ছবি ও ভিডিও এক মাস ক্যাশে থাকবে, পেজ ও নোটিফিকেশন সবসময় নতুন করে আসবে
  fs.writeFileSync(path.join(OUT, '_headers'), [
    '/index.html',
    '  Cache-Control: no-cache',
    '/notifications.json',
    '  Cache-Control: no-cache',
    '/img/*',
    '  Cache-Control: public, max-age=2592000',
    '/videos/*',
    '  Cache-Control: public, max-age=2592000',
    ''
  ].join('\n'));

  const kb = n => (n / 1024).toFixed(1) + ' KB';
  console.log(`index.html: ${kb(src.length)} -> ${kb(min.length)}`);
}

main();
