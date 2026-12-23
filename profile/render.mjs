import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import subsetFont from "subset-font";
import * as simpleIcons from "simple-icons";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(
  await readFile(path.join(root, "profile/config.json"), "utf8"),
);

const THEMES = {
  light: {
    card: "#FBF3EC",
    border: "#EAD3CC",
    text: "#1E0B0C",
    sub: "#7A5E5A",
    squares: ["#F1E2DD", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"],
  },
  dark: {
    card: "#140A0B",
    border: "#2E1A1C",
    text: "#FBF3EC",
    sub: "#A98F8B",
    squares: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"],
  },
};

const LOOP = 12;

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function sevenShades(theme) {
  const [a, b, c, d, e] = theme.squares;
  return [a, b, "#F4A49B", c, "#D63A3A", d, e].map((shade, i) =>
    theme === THEMES.dark
      ? [a, "#3D0A0E", b, c, "#C11117", d, e][i]
      : shade,
  );
}

const fontCache = new Map();
async function fontCss(texts) {
  const glyphs = [...new Set(texts.join(""))].sort().join("");
  if (fontCache.has(glyphs)) return fontCache.get(glyphs);
  const faces = [];
  for (const weight of [400, 700]) {
    const source = await readFile(
      path.join(
        root,
        `node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${weight}-normal.woff`,
      ),
    );
    const subset = await subsetFont(source, glyphs || " ", {
      targetFormat: "woff2",
    });
    faces.push(
      `@font-face{font-family:'JetBrains Mono';font-weight:${weight};src:url(data:font/woff2;base64,${subset.toString("base64")}) format('woff2')}`,
    );
  }
  const css = faces.join("");
  fontCache.set(glyphs, css);
  return css;
}

async function makeSvg(themeName, width, height, body, texts, extraCss = "") {
  const theme = THEMES[themeName];
  const css = `
${await fontCss(texts)}
text{font-family:'JetBrains Mono',monospace;fill:${theme.text}}
.sub{fill:${theme.sub}}
.accent{fill:${theme.squares[3]}}
.pop,.fade,.flip,.drop{animation-duration:${LOOP}s;animation-timing-function:ease;animation-iteration-count:infinite;animation-fill-mode:both}
.pop{transform-box:fill-box;transform-origin:center;animation-name:pop}
.fade{animation-name:fade}
.flip{transform-box:fill-box;transform-origin:center;animation-name:flip}
.drop{animation-name:drop}
@keyframes pop{0%{opacity:0;transform:scale(.2)}4%{opacity:1;transform:scale(1)}80%{opacity:1;transform:scale(1)}86%,100%{opacity:0;transform:scale(.2)}}
@keyframes fade{0%{opacity:0;transform:translateY(8px)}5%{opacity:1;transform:translateY(0)}80%{opacity:1}86%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:rotateX(90deg)}5%{opacity:1;transform:rotateX(0)}80%{opacity:1;transform:rotateX(0)}86%,100%{opacity:0;transform:rotateX(90deg)}}
@keyframes drop{0%{opacity:0;transform:translateY(-26px)}5%{opacity:1;transform:translateY(0)}80%{opacity:1;transform:translateY(0)}86%,100%{opacity:0;transform:translateY(-10px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
<style>${css}${extraCss}</style>
<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="18" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>
${body}
</svg>
`;
}

function delay(seconds) {
  return ` style="animation-delay:${seconds.toFixed(2)}s"`;
}

function sampleData() {
  const random = seededRandom(12106);
  const calendar = [];
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  for (let i = 370; i >= 0; i--) {
    const date = new Date(end);
    date.setDate(end.getDate() - i);
    const day = date.getDay();
    let count =
      random() < (day === 0 || day === 6 ? 0.45 : 0.22)
        ? 0
        : 1 + Math.floor(random() * 9);
    calendar.push({ date: date.toISOString().slice(0, 10), count });
  }
  for (let i = 120; i < 141; i++) {
    calendar[i].count = 3 + Math.floor(random() * 8);
  }
  calendar[119].count = 0;
  calendar[141].count = 0;
  for (let i = calendar.length - 6; i < calendar.length; i++) {
    calendar[i].count = Math.max(calendar[i].count, 2);
  }
  return {
    sample: true,
    followers: 31,
    repos: 14,
    stars: 23,
    pullRequests: 18,
    issues: 9,
    commitsPastYear: 412,
    totalContributions: calendar.reduce((sum, day) => sum + day.count, 0),
    calendar,
    projects: config.projects || [],
    certifications: config.certifications || [],
    languages: [
      { name: "TypeScript", size: 3800, color: "#3178c6" },
      { name: "Python", size: 2700, color: "#3572A5" },
      { name: "JavaScript", size: 1800, color: "#f1e05a" },
      { name: "HTML", size: 700, color: "#e34c26" },
      { name: "CSS", size: 500, color: "#663399" },
      { name: "Other", size: 500, color: "#8b8b8b" },
    ],
  };
}

async function loadData() {
  if (process.env.PROFILE_REQUIRE_LIVE === "1") {
    const data = JSON.parse(
      await readFile(path.join(root, "profile/data/github.json"), "utf8"),
    );
    const ageMs = Date.now() - new Date(data.fetchedAt).getTime();
    if (!data.fetchedAt || ageMs > 24 * 60 * 60 * 1000) {
      throw new Error("Live GitHub data is missing or stale; refusing sample data.");
    }
    return { ...data, sample: false };
  }
  try {
    const data = JSON.parse(
      await readFile(path.join(root, "profile/data/github.json"), "utf8"),
    );
    return { ...data, sample: false };
  } catch {
    return sampleData();
  }
}

function streaks(calendar) {
  let longest = { length: 0, start: null, end: null };
  let run = 0;
  let runStart = null;
  for (const day of calendar) {
    if (day.count > 0) {
      if (run === 0) runStart = day.date;
      run++;
      if (run > longest.length) {
        longest = { length: run, start: runStart, end: day.date };
      }
    } else {
      run = 0;
      runStart = null;
    }
  }
  let current = 0;
  let index = calendar.length - 1;
  if (index >= 0 && calendar[index].count === 0) index--;
  const currentEnd = index >= 0 ? calendar[index].date : null;
  while (index >= 0 && calendar[index].count > 0) {
    current++;
    index--;
  }
  return {
    longest,
    current: {
      length: current,
      start: current ? calendar[index + 1].date : null,
      end: currentEnd,
    },
  };
}

function formatDate(iso) {
  if (!iso) return "-";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function sampleLabel(theme, x, y, data) {
  if (!data.sample) return "";
  return `<g class="fade"><rect x="${x}" y="${y}" width="118" height="26" rx="13" fill="none" stroke="${theme.squares[2]}"/><text x="${x + 59}" y="${y + 17}" font-size="13" text-anchor="middle" class="sub">Sample data</text></g>`;
}

const PIXEL_FONT = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
};

async function photoGrid() {
  let photoInput = path.join(root, config.photo);
  try {
    await readFile(photoInput);
  } catch {
    const encoded = await readFile(`${photoInput}.b64`, "utf8");
    photoInput = Buffer.from(encoded.replace(/\s/g, ""), "base64");
  }
  const { data } = await sharp(photoInput)
    .extract({ left: 18, top: 0, width: 116, height: 116 })
    .normalize()
    .resize(40, 40)
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return [...data].map((value) => value / 255);
}

async function headerCard(themeName, luminance) {
  const theme = THEMES[themeName];
  const shades = sevenShades(theme);
  const pitch = 8.5;
  const cell = 7;
  let photo = "";
  luminance.forEach((value, i) => {
    const x = 36 + (i % 40) * pitch;
    const y = 41 + Math.floor(i / 40) * pitch;
    const level =
      themeName === "light"
        ? Math.round((1 - value) * 6)
        : Math.round(value * 6);
    const fill =
      themeName === "light" && value > 0.94 ? theme.squares[0] : shades[level];
    const d = ((i % 40) + Math.floor(i / 40)) * 0.012;
    photo += `<rect class="pop" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.6" fill="${fill}"${delay(d)}/>`;
  });

  const name = config.name.toUpperCase();
  const cols = name.length * 6 - 1;
  const namePitch = 19;
  const nameX = 1240 - cols * namePitch;
  const nameY = 78;
  const random = seededRandom(20261215);
  let grid = "";
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < cols; col++) {
      const letterIndex = Math.floor(col / 6);
      const letterCol = col % 6;
      const lit =
        letterCol < 5 &&
        PIXEL_FONT[name[letterIndex]]?.[row][letterCol] === "1";
      const x = nameX + col * namePitch;
      const y = nameY + row * namePitch;
      const baseShade = theme.squares[Math.floor(random() * 3)];
      const d = 0.25 + col * 0.035 + row * 0.02;
      if (lit) {
        grid += `<rect x="${x}" y="${y}" width="16" height="16" rx="3" fill="${baseShade}"/><rect class="name-lit" x="${x}" y="${y}" width="16" height="16" rx="3" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1.2" style="animation-delay:${d.toFixed(2)}s"/>`;
      } else {
        grid += `<rect class="pop" x="${x}" y="${y}" width="16" height="16" rx="3" fill="${baseShade}" opacity="0.16"${delay(col * 0.012)}/>`;
      }
    }
  }
  const sweepWidth = cols * namePitch;
  const body = `${photo}${grid}
<defs><linearGradient id="sweep" x1="0" x2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
<clipPath id="name-clip"><rect x="${nameX}" y="${nameY}" width="${sweepWidth}" height="${7 * namePitch}"/></clipPath></defs>
<g clip-path="url(#name-clip)"><rect class="sweep" x="${nameX - 180}" y="${nameY}" width="180" height="${7 * namePitch}" fill="url(#sweep)"/></g>
<text class="fade" x="${nameX}" y="262" font-size="27" font-weight="700">${esc(config.role.split("·")[0].trim())}</text>
<text class="fade" x="${nameX}" y="300" font-size="27" font-weight="700" style="animation-delay:.15s">${esc(config.role.split("·")[1].trim())}</text>
<text class="fade sub" x="${nameX}" y="342" font-size="24" style="animation-delay:.25s">${esc(config.location)} · @${esc(config.username)}</text>`;
  const extraCss = `
.name-lit{animation:nameLight ${LOOP}s ease infinite both}
@keyframes nameLight{0%,6%{opacity:0}14%,80%{opacity:1}86%,100%{opacity:0}}
.sweep{animation:sweep ${LOOP}s ease infinite both}
@keyframes sweep{0%,12%{transform:translateX(0);opacity:0}18%{opacity:1}38%,100%{transform:translateX(${sweepWidth + 360}px);opacity:0}}`;
  return makeSvg(themeName, 1280, 420, body, [
    config.role,
    config.location,
    config.username,
    "·@",
  ], extraCss);
}

function aboutCard(themeName) {
  const theme = THEMES[themeName];
  const rows = config.about
    .map((item, i) => {
      const y = 104 + i * 52;
      const hash = createHash("sha1").update(item.message).digest("hex").slice(0, 7);
      const head =
        i === 0
          ? `<text x="200" y="${y}" font-size="22" class="accent">(HEAD -&gt; main)</text>`
          : "";
      const messageX = i === 0 ? 424 : 200;
      return `<g class="fade" style="animation-delay:${(0.2 + i * 0.35).toFixed(2)}s">
<rect x="62" y="${y - 15}" width="16" height="16" rx="3" fill="${theme.squares[i === 0 ? 3 : 2]}"/>
<text x="96" y="${y}" font-size="22" class="accent">${hash}</text>${head}
<text x="${messageX}" y="${y}" font-size="23">${esc(item.message)}</text>
<text x="1210" y="${y}" font-size="20" text-anchor="end" class="sub">${esc(item.date)}</text></g>`;
    })
    .join("");
  const body = `<text class="fade" x="48" y="54" font-size="27" font-weight="700">$ git log --graph --oneline</text>
<line class="branch" x1="70" y1="96" x2="70" y2="268" stroke="${theme.squares[2]}" stroke-width="4" stroke-linecap="round"/>
${rows}`;
  const extraCss = `
.branch{stroke-dasharray:172;animation:branch ${LOOP}s ease infinite both}
@keyframes branch{0%{stroke-dashoffset:172}16%,80%{stroke-dashoffset:0}86%,100%{stroke-dashoffset:172}}`;
  return makeSvg(themeName, 1280, 310, body, [
    "$ git log --graph --oneline",
    "(HEAD -> main)",
    ...config.about.flatMap((item) => [item.message, item.date]),
    "0123456789abcdef",
  ], extraCss);
}

const ICON_KEYS = {
  Python: "siPython",
  TypeScript: "siTypescript",
  JavaScript: "siJavascript",
  React: "siReact",
  "Next.js": "siNextdotjs",
  FastAPI: "siFastapi",
  "Node.js": "siNodedotjs",
  MongoDB: "siMongodb",
  PostgreSQL: "siPostgresql",
  Docker: "siDocker",
  Linux: "siLinux",
  Git: "siGit",
  "GitHub Actions": "siGithubactions",
  Jenkins: "siJenkins",
  Grafana: "siGrafana",
  Prometheus: "siPrometheus",
  Instagram: "siInstagram",
  GitHub: "siGithub",
  Email: "siGmail",
};

function iconSvg(name, x, y, size, themeName) {
  const theme = THEMES[themeName];
  if (name === "LinkedIn") {
    return `<g transform="translate(${x} ${y})" fill="none" stroke="${theme.squares[3]}" stroke-width="2.4">
<rect x="1" y="1" width="${size - 2}" height="${size - 2}" rx="7"/>
<text x="${size / 2}" y="${size / 2 + size * 0.18}" font-size="${size * 0.52}" font-weight="700" text-anchor="middle" fill="${theme.squares[3]}" stroke="none">in</text></g>`;
  }
  const icon = simpleIcons[ICON_KEYS[name]];
  if (!icon) return "";
  let fill = `#${icon.hex}`;
  const value = parseInt(icon.hex, 16);
  const luminance =
    (0.299 * (value >> 16) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)) /
    255;
  if (themeName === "dark" && luminance < 0.18) fill = theme.text;
  if (themeName === "light" && luminance > 0.88) fill = theme.text;
  const scale = size / 24;
  return `<path transform="translate(${x} ${y}) scale(${scale})" d="${icon.path}" fill="${fill}"/>`;
}

function stackCard(themeName) {
  const theme = THEMES[themeName];
  const tiles = config.stack
    .map((name, i) => {
      const col = i % 8;
      const row = Math.floor(i / 8);
      const x = 31 + col * 154;
      const y = 76 + row * 122;
      return `<g class="flip" style="animation-delay:${(i * 0.09).toFixed(2)}s">
<rect x="${x}" y="${y}" width="140" height="106" rx="14" fill="none" stroke="${theme.border}" stroke-width="2"/>
${iconSvg(name, x + 46, y + 14, 48, themeName)}
<text x="${x + 70}" y="${y + 90}" font-size="${name.length > 11 ? 15 : 17}" text-anchor="middle">${esc(name)}</text></g>`;
    })
    .join("");
  const body = `<text class="fade" x="48" y="52" font-size="27" font-weight="700">Stack</text>${tiles}`;
  return makeSvg(themeName, 1280, 340, body, ["Stack", ...config.stack, "in"]);
}

function statsCard(themeName, data) {
  const theme = THEMES[themeName];
  const stats = [
    ["Contributions", data.totalContributions],
    ["PRs", data.pullRequests],
    ["Issues", data.issues],
    ["Stars", data.stars],
    ["Repos", data.repos],
  ];
  const baseline = 292;
  const towers = stats
    .map(([label, value], i) => {
      const x = 52 + i * 112;
      const blocks = Math.max(
        1,
        Math.min(9, Math.round(1 + Math.log10(value + 1) * 3.2)),
      );
      let tower = "";
      for (let level = 0; level < blocks; level++) {
        const y = baseline - (level + 1) * 22;
        const shade = theme.squares[Math.min(4, 1 + Math.floor(level / 3))];
        tower += `<rect class="drop" x="${x}" y="${y}" width="72" height="18" rx="4" fill="${shade}" style="animation-delay:${(i * 0.12 + level * 0.07).toFixed(2)}s"/>`;
      }
      const numberY = baseline - blocks * 22 - 14;
      return `${tower}<text class="fade" x="${x + 36}" y="${numberY}" font-size="25" font-weight="700" text-anchor="middle" style="animation-delay:${(0.5 + i * 0.12).toFixed(2)}s">${value}</text>
<text x="${x + 36}" y="${baseline + 32}" font-size="18" text-anchor="middle" class="sub">${label}</text>`;
    })
    .join("");
  const body = `<text class="fade" x="36" y="52" font-size="27" font-weight="700">Stats</text>
${sampleLabel(theme, 476, 28, data)}
<line x1="36" y1="${baseline + 4}" x2="594" y2="${baseline + 4}" stroke="${theme.border}" stroke-width="3"/>
${towers}
<text x="36" y="348" font-size="14" class="sub">contributions: past year · ${data.followers} followers${data.fetchedAt ? ` · updated ${formatDate(data.fetchedAt.slice(0, 10))}` : ""}</text>`;
  return makeSvg(themeName, 630, 366, body, [
    "Stats Sample data contributions: past year · followers",
    ...stats.flatMap(([label, value]) => [label, String(value)]),
    String(data.followers),
  ]);
}

function languagesCard(themeName, data) {
  const theme = THEMES[themeName];
  const total = data.languages.reduce((sum, lang) => sum + lang.size, 0) || 1;
  const top = data.languages.slice(0, 5);
  const otherSize = data.languages
    .slice(5)
    .reduce((sum, lang) => sum + lang.size, 0);
  const entries = otherSize
    ? [...top, { name: "Other", size: otherSize, color: "#8b8b8b" }]
    : top;
  const shares = entries.map((lang) => ({
    ...lang,
    percent: Math.round((lang.size / total) * 100),
  }));
  const drift = 100 - shares.reduce((sum, lang) => sum + lang.percent, 0);
  if (shares.length) shares[0].percent += drift;

  const squares = [];
  shares.forEach((lang) => {
    for (let i = 0; i < lang.percent; i++) squares.push(lang);
  });
  while (squares.length < 100) squares.push(shares[shares.length - 1]);
  const grid = squares
    .slice(0, 100)
    .map((lang, i) => {
      const x = 36 + (i % 10) * 30;
      const y = 78 + Math.floor(i / 10) * 26;
      return `<rect class="pop" x="${x}" y="${y}" width="25" height="21" rx="4" fill="${lang.color || theme.squares[2]}" style="animation-delay:${(i * 0.012).toFixed(2)}s"/>`;
    })
    .join("");
  const legend = shares
    .map(
      (lang, i) => `<g class="fade" style="animation-delay:${(0.3 + i * 0.12).toFixed(2)}s">
<rect x="368" y="${84 + i * 38}" width="16" height="16" rx="3" fill="${lang.color || theme.squares[2]}"/>
<text x="396" y="${98 + i * 38}" font-size="19">${esc(lang.name)}</text>
<text x="594" y="${98 + i * 38}" font-size="19" text-anchor="end" class="sub">${lang.percent}%</text></g>`,
    )
    .join("");
  const body = `<text class="fade" x="36" y="52" font-size="27" font-weight="700">Languages</text>
${sampleLabel(theme, 476, 28, data)}${grid}${legend}
<text x="36" y="356" font-size="14" class="sub">by bytes across public repositories</text>`;
  return makeSvg(themeName, 630, 366, body, [
    "Languages Sample data by bytes across public repositories",
    ...shares.flatMap((lang) => [lang.name, `${lang.percent}%`]),
  ]);
}

function streakCard(themeName, data) {
  const theme = THEMES[themeName];
  const calendar = data.calendar.slice(-371);
  const result = streaks(calendar);
  const longestDates = new Set();
  if (result.longest.start) {
    const start = calendar.findIndex((day) => day.date === result.longest.start);
    for (let i = start; i < start + result.longest.length; i++) {
      if (calendar[i]) longestDates.add(calendar[i].date);
    }
  }
  let streakIndex = 0;
  const cells = calendar
    .map((day, i) => {
      const week = Math.floor(i / 7);
      const row = i % 7;
      const x = 48 + week * 18;
      const y = 92 + row * 18;
      const level =
        day.count === 0 ? 0 : day.count < 3 ? 1 : day.count < 6 ? 2 : day.count < 10 ? 3 : 4;
      let cell = `<rect x="${x}" y="${y}" width="14" height="14" rx="3" fill="${theme.squares[level]}"/>`;
      if (longestDates.has(day.date)) {
        cell += `<rect class="streak-lit" x="${x}" y="${y}" width="14" height="14" rx="3" fill="${theme.squares[4]}" stroke="${theme.text}" stroke-width="1" style="animation-delay:${(0.4 + streakIndex * 0.09).toFixed(2)}s"/>`;
        streakIndex++;
      }
      return cell;
    })
    .join("");
  const panelX = 1032;
  const body = `<text class="fade" x="48" y="54" font-size="27" font-weight="700">Contribution streak</text>
${sampleLabel(theme, 820, 30, data)}
${cells}
<g class="fade" style="animation-delay:.3s">
<text x="${panelX}" y="112" font-size="42" font-weight="700">${data.totalContributions}</text>
<text x="${panelX}" y="140" font-size="17" class="sub">contributions</text>
<text x="${panelX}" y="198" font-size="42" font-weight="700">${result.current.length} days</text>
<text x="${panelX}" y="226" font-size="17" class="sub">current streak</text>
<text x="${panelX}" y="284" font-size="42" font-weight="700" class="accent">${result.longest.length} days</text>
<text x="${panelX}" y="312" font-size="17" class="sub">longest streak</text>
<text x="${panelX}" y="340" font-size="15" class="sub">${formatDate(result.longest.start)} - ${formatDate(result.longest.end)}</text></g>`;
  const extraCss = `
.streak-lit{transform-box:fill-box;transform-origin:center;animation:streakLight ${LOOP}s ease infinite both}
@keyframes streakLight{0%,4%{opacity:0;transform:scale(.4)}9%,80%{opacity:1;transform:scale(1)}86%,100%{opacity:0;transform:scale(.4)}}`;
  return makeSvg(themeName, 1280, 366, body, [
    "Contribution streak Sample data contributions current streak longest streak days -",
    String(data.totalContributions),
    String(result.current.length),
    String(result.longest.length),
    formatDate(result.longest.start),
    formatDate(result.longest.end),
  ], extraCss);
}

function projectsHeading(themeName) {
  const theme = THEMES[themeName];
  const squares = Array.from({ length: 12 }, (_, i) =>
    `<rect class="pop" x="${1010 + i * 18}" y="34" width="13" height="13" rx="3" fill="${theme.squares[i % 5]}" style="animation-delay:${(i * 0.06).toFixed(2)}s"/>`,
  ).join("");
  const body = `<text class="fade" x="48" y="58" font-size="30" font-weight="700">Projects</text>${squares}`;
  return makeSvg(themeName, 1280, 92, body, ["Projects"]);
}

function wrapText(text, maxChars) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    if (`${line} ${word}`.trim().length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = `${line} ${word}`.trim();
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

function projectCard(themeName, project, index) {
  const theme = THEMES[themeName];
  const descriptionText =
    project.description ||
    `Pinned on GitHub${project.pushedAt ? ` · updated ${formatDate(project.pushedAt.slice(0, 10))}` : ""}`;
  const description = wrapText(descriptionText, 44)
    .map(
      (line, i) =>
        `<text x="36" y="${100 + i * 27}" font-size="20" class="sub">${esc(line)}</text>`,
    )
    .join("");
  let tagX = 36;
  const tags = (project.tags || [])
    .filter((tag) => {
      const fits = tagX + tag.length * 11 + 26 <= 594;
      if (fits) tagX += tag.length * 11 + 38;
      return fits;
    })
    .map((tag, i, shown) => {
      tagX = 36 + shown.slice(0, i).reduce((sum, t) => sum + t.length * 11 + 38, 0);
      const width = tag.length * 11 + 26;
      const pill = `<g><rect x="${tagX}" y="168" width="${width}" height="30" rx="15" fill="none" stroke="${theme.squares[2]}"/><text x="${tagX + width / 2}" y="189" font-size="15" text-anchor="middle">${esc(tag)}</text></g>`;
      return pill;
    })
    .join("");
  const motif = Array.from({ length: 4 }, (_, i) =>
    `<rect class="pop" x="${516 + i * 20}" y="34" width="14" height="14" rx="3" fill="${theme.squares[(index + i) % 5]}" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`,
  ).join("");
  const body = `<g class="fade" style="animation-delay:${(index * 0.12).toFixed(2)}s">
<text x="36" y="62" font-size="30" font-weight="700">${esc(project.name)}</text>
<text x="594" y="62" font-size="28" text-anchor="end" class="accent">↗</text>
${description}
<circle cx="44" cy="146" r="7" fill="${project.languageColor || theme.squares[3]}"/>
<text x="62" y="153" font-size="17">${esc(project.language)}</text>
${tags}</g>${motif}`;
  return makeSvg(themeName, 630, 216, body, [
    project.name,
    descriptionText,
    project.language,
    ...(project.tags || []),
    "↗",
  ]);
}


function certificationsHeading(themeName) {
  const theme = THEMES[themeName];
  const squares = Array.from({ length: 18 }, (_, i) =>
    `<rect class="pop" x="${48 + i * 24}" y="82" width="17" height="17" rx="3" fill="${theme.squares[i % 5]}" style="animation-delay:${(i * 0.05).toFixed(2)}s"/>`,
  ).join("");
  return makeSvg(themeName, 1280, 124, `<text class="fade" x="48" y="58" font-size="34" font-weight="700">Certifications</text>${squares}`, ["Certifications"]);
}

function certificationCard(themeName, cert, index) {
  const theme = THEMES[themeName];
  const motif = Array.from({ length: 5 }, (_, i) =>
    `<rect class="pop" x="${36 + i * 20}" y="164" width="14" height="14" rx="3" fill="${theme.squares[(index + i) % 5]}" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`,
  ).join("");
  const body = `<g class="fade" style="animation-delay:${(index * 0.15).toFixed(2)}s">
<rect x="36" y="38" width="18" height="18" rx="4" fill="${theme.squares[3]}"/>
<text x="70" y="62" font-size="21" font-weight="700">${esc(cert.name)}</text>
<text x="70" y="102" font-size="21" class="sub">${esc(cert.detail)}</text>
<text x="70" y="142" font-size="20">${esc(cert.valid)}</text>
<text x="594" y="178" font-size="19" text-anchor="end" class="accent">Verify on Credly ↗</text></g>${motif}`;
  return makeSvg(themeName, 630, 204, body, [cert.name, cert.detail, cert.valid, "Verify on Credly ↗"]);
}

function highlightsCard(themeName) {
  const theme = THEMES[themeName];
  let y = 104;
  const rows = config.highlights.map((item, i) => {
    const lines = wrapText(item, 88);
    const row = `<g class="fade" style="animation-delay:${(0.15 + i * 0.18).toFixed(2)}s">
<rect x="48" y="${y - 15}" width="16" height="16" rx="3" fill="${theme.squares[i % 5]}"/>
${lines.map((line, j) => `<text x="84" y="${y + j * 29}" font-size="21">${esc(line)}</text>`).join("")}</g>`;
    y += lines.length * 29 + 22;
    return row;
  }).join("");
  const squares = Array.from({ length: 18 }, (_, i) =>
    `<rect class="pop" x="${760 + i * 24}" y="34" width="17" height="17" rx="3" fill="${theme.squares[i % 5]}" style="animation-delay:${(i * 0.05).toFixed(2)}s"/>`,
  ).join("");
  return makeSvg(themeName, 1280, y + 18, `<text class="fade" x="48" y="58" font-size="34" font-weight="700">Highlights</text>${squares}${rows}`, ["Highlights", ...config.highlights]);
}

function linkCard(themeName, link) {
  const body = `<g class="flip">
${iconSvg(link.label, 58, 28, 40, themeName)}
<text x="118" y="58" font-size="23" font-weight="700">${esc(link.label)}</text></g>`;
  return makeSvg(themeName, 300, 96, body, [link.label, "in"]);
}

function footerCard(themeName) {
  const theme = THEMES[themeName];
  const bar = Array.from({ length: 40 }, (_, i) =>
    `<rect class="pop" x="${48 + i * 22}" y="82" width="17" height="17" rx="3" fill="${theme.squares[i < 8 ? 2 : 3]}" style="animation-delay:${(0.3 + i * 0.045).toFixed(2)}s"/>`,
  ).join("");
  const body = `<text class="fade" x="48" y="54" font-size="26" font-weight="700">$ git push origin main</text>
${bar}
<g class="fade" style="animation-delay:2.2s">
<rect x="48" y="122" width="18" height="18" rx="4" fill="${theme.squares[3]}"/>
<text x="80" y="138" font-size="22">Everything up-to-date</text></g>`;
  return makeSvg(themeName, 1280, 170, body, [
    "$ git push origin main",
    "Everything up-to-date",
  ]);
}

let dataVersion = "";
function picture(name, alt, width) {
  const dynamic =
    name.startsWith("stats-") ||
    name.startsWith("languages-") ||
    name.startsWith("streak-") ||
    name.startsWith("project-live-") ||
    name.startsWith("certification-live-");
  const version = dynamic && dataVersion ? `?v=${dataVersion}` : "";
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg${version}"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg${version}"><img alt="${esc(alt)}" src="profile/cards/${name}-light.svg${version}" width="${width}"></picture>`;
}

function linkedPicture(name, alt, width, url) {
  return `<a href="${esc(url)}">${picture(name, alt, width)}</a>`;
}

function pairRows(cards) {
  const rows = [];
  for (let i = 0; i < cards.length; i += 2) {
    rows.push(cards.slice(i, i + 2).join(" "));
  }
  return rows.join("\n\n");
}

function buildReadme() {
  const projectCards = (data.projects || []).map((project, i) =>
    linkedPicture(
      `project-live-${i + 1}`,
      `${project.name}: ${project.description}`,
      "49%",
      project.url,
    ),
  );
  const linkCards = config.links.map((link, i) =>
    linkedPicture(`link-${i + 1}`, link.label, "23%", link.url),
  );
  const certificationCards = (data.certifications || []).map((cert, i) =>
    linkedPicture(
      `certification-live-${i + 1}`,
      `${cert.name}, ${cert.detail}, ${cert.valid}. Verify on Credly`,
      "49%",
      cert.url,
    ),
  );
  return `${picture("header-clear", `${config.fullName}, ${config.role}, ${config.location}`, "100%")}

${picture("about", "About, shown as a git log", "100%")}

${picture("stack", `Stack: ${config.stack.join(", ")}`, "100%")}

${picture("stats-live", "GitHub stats", "49%")} ${picture("languages-live", "Languages by share of public code", "49%")}

${picture("streak-live", "Contribution graph and streaks", "100%")}

${picture("projects-heading", "Projects", "100%")}

${pairRows(projectCards)}

${linkCards.join(" ")}

${picture("certifications-heading", "Certifications", "100%")}

${pairRows(certificationCards)}

${picture("highlights", `Highlights: ${config.highlights.join(". ")}`, "100%")}

${picture("footer", "git push origin main. Everything up-to-date", "100%")}
`;
}

function buildPreview() {
  const section = (themeName) => {
    const img = (name, width) =>
      `<img src="profile/cards/${name}-${themeName}.svg" style="width:${width}">`;
    return `<section class="${themeName}"><h2>${themeName}</h2><div class="readme">
${img("header-clear", "100%")}${img("about", "100%")}${img("stack", "100%")}
<div class="pair">${img("stats-live", "49%")}${img("languages-live", "49%")}</div>
${img("streak-live", "100%")}${img("projects-heading", "100%")}
${(data.projects || []).map((_, i) => img(`project-live-${i + 1}`, "49%")).join("")}
<div class="links">${img("link-1", "23%")}${img("link-2", "23%")}${img("link-3", "23%")}${img("link-4", "23%")}</div>
${img("certifications-heading", "100%")}${(data.certifications || []).map((_, i) => img(`certification-live-${i + 1}`, "49%")).join("")}${img("highlights", "100%")}${img("footer", "100%")}
</div></section>`;
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Square profile preview</title>
<style>
body{margin:0;font-family:ui-monospace,monospace}
section{padding:32px 16px 48px}
.light{background:#ffffff;color:#1f2328}
.dark{background:#0d1117;color:#f0f6fc}
.readme{max-width:896px;margin:0 auto}
img{display:block;margin:0 0 14px}
.pair,.links{display:flex;justify-content:space-between}
h2{max-width:896px;margin:0 auto 18px;text-transform:capitalize}
</style></head><body>
${section("light")}
${section("dark")}
</body></html>
`;
}

const data = await loadData();
{
  const { fetchedAt, ...versioned } = data;
  let hash = 0;
  const text = JSON.stringify(versioned);
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  dataVersion = hash.toString(36);
}
const luminance = await photoGrid();
const cards = new Map();
for (const themeName of ["light", "dark"]) {
  cards.set(`header-clear-${themeName}`, await headerCard(themeName, luminance));
  cards.set(`about-${themeName}`, await aboutCard(themeName));
  cards.set(`stack-${themeName}`, await stackCard(themeName));
  cards.set(`stats-live-${themeName}`, await statsCard(themeName, data));
  cards.set(`languages-live-${themeName}`, await languagesCard(themeName, data));
  cards.set(`streak-live-${themeName}`, await streakCard(themeName, data));
  cards.set(`projects-heading-${themeName}`, await projectsHeading(themeName));
  for (const [i, project] of (data.projects || []).entries()) {
    cards.set(
      `project-live-${i + 1}-${themeName}`,
      await projectCard(themeName, project, i),
    );
  }
  for (const [i, link] of config.links.entries()) {
    cards.set(`link-${i + 1}-${themeName}`, await linkCard(themeName, link));
  }
  cards.set(`certifications-heading-${themeName}`, await certificationsHeading(themeName));
  for (const [i, cert] of (data.certifications || []).entries()) {
    cards.set(
      `certification-live-${i + 1}-${themeName}`,
      await certificationCard(themeName, cert, i),
    );
  }
  cards.set(`highlights-${themeName}`, await highlightsCard(themeName));
  cards.set(`footer-${themeName}`, await footerCard(themeName));
}

await mkdir(path.join(root, "profile/cards"), { recursive: true });
for (const [name, svg] of cards) {
  await writeFile(path.join(root, `profile/cards/${name}.svg`), svg);
}
await writeFile(path.join(root, "README.md"), buildReadme());
await writeFile(path.join(root, "preview.html"), buildPreview());
console.log(
  `Rendered ${cards.size} cards (${data.sample ? "sample data" : "fetched data"}), README.md and preview.html.`,
);
