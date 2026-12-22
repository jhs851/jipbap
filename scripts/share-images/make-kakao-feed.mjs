// 카카오톡 공유 카드 그림 7장을 만든다 (tickets-v3 F3-75 13번, design-v3 62.4 "그림 내용").
//   node scripts/share-images/make-kakao-feed.mjs
// 원본은 designer의 손 SVG docs/stitch-export/v3-share-illust-type-{이름}.svg (viewBox 0 0 800 400)다.
// SVG를 고치지 않고 800 × 400 PNG로 그대로 그린다(색·좌표를 바꾸지 않는다). 그림을 바꿀 때는 SVG를 고치고
// 파일 이름의 번호(-v2)와 앱의 주소(mobile/src/kakao-share/share-image.ts)를 함께 올린다.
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
const VERSION = "v2";
const NAMES = [
  "salad",
  "rice",
  "noodle",
  "stew",
  "stirfry",
  "grill",
  "default",
];

function page(svg) {
  return `<!doctype html><html><body style="margin:0;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;line-height:0">${svg}</body></html>`;
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  deviceScaleFactor: 1,
});
const tab = await context.newPage();
for (const name of NAMES) {
  const svg = readFileSync(
    join(root, "docs", "stitch-export", `v3-share-illust-type-${name}.svg`),
    "utf8",
  );
  await tab.setContent(page(svg), { waitUntil: "load" });
  const out = join(
    root,
    "public",
    "share",
    `kakao-feed-${name}-${VERSION}.png`,
  );
  await tab.screenshot({
    path: out,
    clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
  });
  console.log(out);
}
await browser.close();
