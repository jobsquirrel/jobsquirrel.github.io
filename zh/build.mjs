// node zh/build.mjs — makes the Chinese pages in zh/ from the English pages and zh/text.txt. It stops when an English
// page says something that has no Chinese yet. Names of buttons and menus stay in English: the app is in English.
import fs from "node:fs";
import path from "node:path";

const zh = import.meta.dirname;
const root = path.dirname(zh);
const SAME = new Set(
  "Seek|LinkedIn|Trade Me Jobs|Indeed|SEEK Grad|Prosple|Student Job Search|SEEK Volunteer|Hays|Education Gazette|Interested|Applied|Interview|Offer|Rejected|macOS|Windows|Linux|.deb|AppImage|GitHub|Mac|Ctrl|Delete|Esc|JobSquirrel|English|mzha508@gmail.com|JOB|CV|OFFER!".split("|"),
);
const plain = (html) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

const text = fs
  .readFileSync(path.join(zh, "text.txt"), "utf8")
  .split("\n\n")
  .map((p) => p.split("\n").filter((l) => l && !l.startsWith("# ")))
  .filter((p) => p.length === 2);
const byPlain = new Map(text.map(([en, cn]) => [plain(en), plain(cn)]));
const longest = [...text].sort((a, b) => b[0].length - a[0].length);
const problems = [];

for (const page of ["index.html", "help.html", "contact.html"]) {
  let html = fs.readFileSync(path.join(root, page), "utf8");
  // Whole pieces only: what stands between two tags, or a whole attribute. The longest first, each put in its place at
  // the end, so that the name of a button inside a Chinese sentence stays as it is in the app.
  longest.forEach(([en], i) => {
    html = html.replaceAll(`>${en}<`, `>\u0001${i}\u0002<`).replaceAll(`"${en}"`, `"\u0001${i}\u0002"`);
  });
  html = html.replace(/\u0001(\d+)\u0002/g, (_, i) => longest[i][1]);
  html = html
    // The questions for search engines, word for word as on the page.
    .replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (_, json) => {
      const data = JSON.parse(json);
      for (const q of data.mainEntity ?? [])
        for (const [o, key] of [[q, "name"], [q.acceptedAnswer, "text"]]) {
          if (!byPlain.has(o[key]) && !/[\u4e00-\u9fff]/.test(o[key])) problems.push(`${page}: ${o[key]}`);
          o[key] = byPlain.get(o[key]) ?? o[key];
        }
      if (data.url) data.url += "zh/";
      return `<script type="application/ld+json">\n${JSON.stringify({ ...data, inLanguage: "zh-Hans" }, null, 2)}\n</script>`;
    })
    .replace('<html lang="en">', '<html lang="zh-Hans">')
    .replace(/<script>try\{if\(localStorage[^\n]*\n/, "")
    .replace(/<a class="lang"[^>]*>.*?<\/a>/, `<a class="lang" href="../${page === "index.html" ? "" : page}" lang="en" hreflang="en" onclick="try{localStorage.setItem('lang','en')}catch(e){}">English</a>`)
    .replace(/(rel="canonical" href="https:\/\/jobsquirrel\.nz\/)/, "$1zh/")
    .replace(/(property="og:url" content="https:\/\/jobsquirrel\.nz\/)/, "$1zh/")
    .replaceAll('class="brand" href="/"', 'class="brand" href="/zh/"')
    .replace(/((?:src|srcset|href)=")((?:media|screens|figures|fonts)\/|squirrel\.svg|style\.css)/g, "$1../$2")
    .replaceAll('"Download for Windows"', '"下载 Windows 版"')
    .replaceAll('"Download for Linux (.deb)"', '"下载 Linux 版（.deb）"');
  // What is left in English, without scripts, styles, and the names of buttons and commands.
  const left = html.replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<(b|kbd)>[^<]*<\/\2>/g, "");
  const pieces = [
    ...left.split(/<[^>]*>/),
    ...[...left.matchAll(/(?:alt|aria-label|data-label|content)="([^"]*)"/g)].map((m) => m[1]),
  ].map((t) => t.replace(/\s+/g, " ").trim());
  for (const t of pieces)
    if (/[a-z]{3,} [a-z]{2,} [a-z]{2,}/.test(t) && !/[\u4e00-\u9fff]/.test(t) && !SAME.has(t)) problems.push(`${page}: ${t}`);
  fs.writeFileSync(path.join(zh, page), html);
}
if (problems.length) {
  console.error(`No Chinese in zh/text.txt for:\n${[...new Set(problems)].join("\n")}`);
  process.exit(1);
}
console.log("zh: index.html, help.html and contact.html made");
