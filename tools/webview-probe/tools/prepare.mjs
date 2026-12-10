// 시험 앱 2의 Documents 채우기: 앱 생성 주입 파일 글자 그대로, 앱 판정 함수 묶음, 사례, 가짜 쿠팡 html (스크립트는 안에 넣고 nonce CSP)
// 사용: node <이 파일> <저장소> <Documents> <cart|save>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [repo, docs, kind] = process.argv.slice(2);
const ext = join(repo, "extension");
const { build } = await import(
  join(ext, "node_modules/vite/dist/node/index.js")
);
mkdirSync(join(docs, "fixtures"), { recursive: true });
const gen = await import(
  join(repo, `mobile/src/coupang-webview/generated/${kind}-inject.ts`)
);
writeFileSync(
  join(docs, "inject.js"),
  kind === "cart" ? gen.CART_INJECT_SOURCE : gen.SAVE_INJECT_SOURCE,
);
const out = await build({
  configFile: false,
  logLevel: "warn",
  root: repo,
  build: {
    write: false,
    minify: false,
    target: "safari16",
    lib: {
      entry: join(repo, "mobile/src/coupang-webview/navigation-decision.ts"),
      formats: ["iife"],
      name: "jipbapNav",
      fileName: () => "d.js",
    },
  },
});
const code = (Array.isArray(out) ? out : [out])
  .flatMap((o) => o.output)
  .find((f) => f.type === "chunk").code;
writeFileSync(
  join(docs, "decide.js"),
  `${code}\nvar jipbapDecide = jipbapNav.decideNavigation;\n`,
);
const cases = await import(
  join(repo, "mobile/src/coupang-webview/navigation-cases.ts")
);
writeFileSync(join(docs, "cases.json"), JSON.stringify(cases.NAVIGATION_CASES));
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'nonce-fx'; style-src 'self' 'unsafe-inline'">`;
const inline = (html, dir) =>
  html
    .replace(
      /<script src="\/__jipbap-(?:mobile-)?e2e\/([^"]+)"><\/script>/g,
      (_, name) =>
        `<script nonce="fx">${readFileSync(join(dir, name), "utf8")}</script>`,
    )
    .replace("<head>", `<head>${CSP}`);
const mfx = join(ext, "e2e/mobile-cart/fixtures"),
  pfx = join(ext, "e2e/fixtures");
writeFileSync(
  join(docs, "fixtures/mobile-product.html"),
  inline(readFileSync(join(mfx, "mobile-product.html"), "utf8"), mfx),
);
const pcPrelude = `<script nonce="fx">window.__pcCart=[];var __f=window.fetch;window.fetch=function(i,o){var u=String(i&&i.url||i);if(u.indexOf('/__jipbap-e2e/cart')!==-1){window.__pcCart.push(u.split('?')[1]||'');return Promise.resolve(new Response(null,{status:204}));}return __f.apply(this,arguments);};</script>`;
writeFileSync(
  join(docs, "fixtures/pc-product.html"),
  inline(
    readFileSync(join(pfx, "coupang-product-page.html"), "utf8"),
    pfx,
  ).replace(`${CSP}`, `${CSP}${pcPrelude}`),
);
writeFileSync(
  join(docs, "fixtures/home.html"),
  inline(readFileSync(join(pfx, "coupang-page.html"), "utf8"), pfx),
);
const page = (title, body, csp = CSP) =>
  `<!doctype html><html lang="ko"><head>${csp}<meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title></head><body>${body}</body></html>`;
writeFileSync(
  join(docs, "fixtures/login.html"),
  page(
    "쿠팡 로그인 (가짜)",
    `<form><input id="login-email-input" type="email" value="simba@example.com"><input id="login-password-input" type="password" value="secret-pw"><button>로그인</button></form>`,
  ),
);
writeFileSync(
  join(docs, "fixtures/cart.html"),
  page(
    "장바구니 (가짜)",
    `<div class="cart-item">등심 200g <input value="2"></div><button>구매하기</button>`,
  ),
);
writeFileSync(
  join(docs, "fixtures/checkout.html"),
  page(
    "주문·결제 (가짜)",
    `<input name="address" value="서울시 어딘가"><input name="cardNumber" value="1234-5678-0000-0000"><button>결제하기</button>`,
  ),
);
// 검색 → 상품: 실제 쿠팡은 상품을 누르면 window.open(새 창 요청)을 보냈다(12-10 시험 앱 1의 실제 쿠팡 기록). 같은 창 링크·target=_blank·pushState는 대조·미확인 경로
writeFileSync(
  join(docs, "fixtures/search.html"),
  page(
    "검색 (가짜)",
    `<a id="go" href="/vp/products/7006">상품</a><a id="blank" target="_blank" href="/vp/products/7006?from=blank">새 창 링크</a>
<a id="blankOut" target="_blank" href="https://evil.example/x">쿠팡 밖 새 창 링크</a>
<button id="open">window.open 상품</button><button id="openOut">window.open 쿠팡 밖</button><button id="openApp">window.open 앱 스킴</button><button id="push">주소만</button>
<script nonce="fx">function on(id,f){document.getElementById(id).addEventListener("click",f);}
on("open",function(){window.open("/vp/products/7006?from=open","_blank");});on("openOut",function(){window.open("https://evil.example/y","_blank");});
on("openApp",function(){window.open("coupang://cart","_blank");});on("push",function(){history.pushState({},"","/vp/products/7006?from=push");});
window.openLater=function(){setTimeout(function(){window.open("/vp/products/7006?from=late","_blank");},1500);};</script>`,
  ),
);
writeFileSync(
  join(docs, "fixtures/scheme.html"),
  page(
    "이동 막기 (가짜)",
    `<a id="a" href="coupang://cart">링크</a>
<script nonce="fx">window.go=function(k){if(k==='loc')location.href='coupang://cart_from_mweb?x=1';if(k==='iframe'){var f=document.createElement('iframe');f.src='coupang://cart';document.body.append(f);}
if(k==='applink')location.href='https://applink.coupang.com/open?page=coupang%3A%2F%2Fhome&fallbackUrl=https%3A%2F%2Fwww.coupang.com%2F%3Ffell%3D1';
if(k==='applinkEvil')location.href='https://applink.coupang.com/open?fallbackUrl=https%3A%2F%2Fevil.example%2F';
if(k==='click')document.getElementById('a').click();if(k==='outside')location.href='https://pay.card-company.example/auth';if(k==='isp')location.href='ispmobile://pay?x=1';
if(k==='iframeHttp'){var g=document.createElement('iframe');g.src='https://ads.example/frame';document.body.append(g);}};</script>`,
    "",
  ),
);
console.log("ok", kind);
