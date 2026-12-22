// 카카오톡 공유 카드 그림 6장을 만든다 (tickets-v3 F3-75 11번, design-v3 62.4 "그림 내용").
//   node scripts/share-images/make-kakao-feed.mjs
// 저장소의 원본에서 만든다: 주 단백질 5장은 docs/icon/recipe/{이름}.svg, 기본 그림은 mobile/assets/images/ios-light.png.
// 800 × 400 바탕 #F2F2F7 가운데에 240 × 240 그림. 실루엣은 단색 #5A6270, 뚫린 곳은 바탕이 보인다. 글자 없음.
// 그리는 것은 extension의 Playwright Chromium이다(저장소에 이미 있는 도구, 배율 1).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const { chromium } = createRequire(join(root, "extension", "package.json"))(
  "@playwright/test",
);

const WIDTH = 800;
const HEIGHT = 400;
const ART = 240;
const CANVAS = "#F2F2F7";
const INK = "#5A6270";
const ICON_RADIUS = 54;
const PROTEINS = ["beef", "pork", "chicken", "seafood", "tofu"];

function page(art) {
  return `<!doctype html><html><body style="margin:0;width:${WIDTH}px;height:${HEIGHT}px;background:${CANVAS};display:flex;align-items:center;justify-content:center">${art}</body></html>`;
}

function proteinArt(name) {
  const svg = readFileSync(
    join(root, "docs", "icon", "recipe", `${name}.svg`),
    "utf8",
  );
  // fill="currentColor" 원본을 색 하나로 그린다
  return `<div style="width:${ART}px;height:${ART}px;color:${INK};line-height:0">${svg.replace(
    "<svg ",
    `<svg width="${ART}" height="${ART}" `,
  )}</div>`;
}

function iconArt() {
  const png = readFileSync(
    join(root, "mobile", "assets", "images", "ios-light.png"),
  );
  return `<img src="data:image/png;base64,${png.toString("base64")}" style="width:${ART}px;height:${ART}px;border-radius:${ICON_RADIUS}px;display:block">`;
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 1,
});
const tab = await context.newPage();
const jobs = [
  ...PROTEINS.map((name) => [name, proteinArt(name)]),
  ["default", iconArt()],
];
for (const [name, art] of jobs) {
  await tab.setContent(page(art), { waitUntil: "load" });
  const out = join(root, "public", "share", `kakao-feed-${name}-v1.png`);
  await tab.screenshot({
    path: out,
    clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
  });
  console.log(out);
}
await browser.close();
