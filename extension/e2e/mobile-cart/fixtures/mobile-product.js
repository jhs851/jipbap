// 가짜 모바일 쿠팡 상품 화면의 움직임 (mobile-product.html). 진짜 쿠팡 코드가 아니다.
// 상품 번호(`/vp/products/{번호}`)마다 크기 탭·묶음 옵션이 다르고, 주소의 질문(`?banner=…&revert=1`)으로 덮개·값 되돌림을 고른다.
// 담기를 누르면 그때 **보이는** 수량 칸의 값과 골라진 탭·옵션이 `window.__cart`에 쌓인다(가짜 장바구니).
// 쿠팡 쪽에서 눌린 것은 `window.__marks`에 센다 (확장이 누르면 안 되는 것이 눌리지 않았는지 본다).
// `?soldOut=…`은 품절 화면 모양을 고른다(맨 아래, stack-v2 E.15.18 (바)).

const PRODUCTS = {
  // 등심: 200g(골라짐)·500g·1kg (계산 예 가·나·마). 이름은 받은 g-open·g-tab처럼 크기마다 다르다 (1kg에 "실속")
  7001: {
    names: {
      "200g": "목우촌 국내산 소고기 등심 구이용 (냉장), 200g, 1개",
      "500g": "목우촌 국내산 소고기 등심 구이용 (냉장), 500g, 1개",
      "1kg": "목우촌 국내산 소고기 실속 등심 구이용 (냉장), 1kg, 1개",
    },
    tabs: [
      ["200g", ["1개", "2개", "3개", "4개", "6개"]],
      ["500g", ["1개", "2개"]],
      ["1kg", ["1개", "3개"]],
    ],
    selected: "200g",
  },
  // 등심: 200g(골라짐)·500g (계산 예 라)
  7002: {
    tabs: [
      ["200g", ["1개", "2개", "3개", "4개", "6개"]],
      ["500g", ["1개", "2개"]],
    ],
    selected: "200g",
  },
  // 받은 g-open 그대로: 1kg·200g(골라짐), 200g은 1·2·3·4·6개, 1kg은 1·3개 (계산 예 타, F3-40 9번)
  7003: {
    tabs: [
      ["1kg", ["1개", "3개"]],
      ["200g", ["1개", "2개", "3개", "4개", "6개"]],
    ],
    selected: "200g",
  },
  // 간장: 500ml(골라짐)·1L·1.8L, 옵션 없음 (계산 예 아)
  7004: {
    tabs: [
      ["500ml", []],
      ["1L", []],
      ["1.8L", []],
    ],
    selected: "500ml",
  },
  // 계란: 10구·15구(골라짐)·30구, 옵션 없음 (계산 예 자·차)
  7005: {
    tabs: [
      ["10구", []],
      ["15구", []],
      ["30구", []],
    ],
    selected: "15구",
  },
  // 받은 egg-open처럼 탭·옵션 없음 (계산 예 파)
  7006: { tabs: [], options: [] },
  // 1kg을 담은 뒤 200g이 품절이라 200g 탭을 눌러도 바뀌지 않는다 (계산 예 하)
  7007: {
    tabs: [
      ["200g", ["1개", "2개", "3개", "4개", "6개"]],
      ["1kg", ["1개", "3개"]],
    ],
    selected: "200g",
    soldOutAfterCart: "200g",
  },
  // 두부: 탭 없이 "1모"·"2모"·"3모" 묶음 (계산 예 카, F3-43 5번)
  7010: { tabs: [], options: ["1모", "2모", "3모"] },
  // 두부: 계산 예 카 그대로 "1모"·"2모" (4 → 2모 × 2, 섞지 않음 — 한 묶음으로 끝남)
  7017: { tabs: [], options: ["1모", "2모"] },
  // 계란: 10-4 실제 상품 1271064981의 옵션 표 한 줄 그대로 (크기 탭 없음, 15구 × 1개 골라짐, F3-44 15번·F3-62 크기 줄)
  7011: { tabs: [], options: ["15구 × 1개", "30구 × 1개", "60구 × 1개"] },
  // 같은 크기 줄 안에 묶음이 둘 (F3-44 15번 ④)
  7012: { tabs: [], options: ["15구 × 1개", "15구 × 2개", "30구 × 1개"] },
  // 다른 크기 줄에만 2개 묶음 — 지금 규칙이면 30구 × 2개(60개)를 고를 수 있던 모양 (팀 기본값 18)
  7014: { tabs: [], options: ["15구 × 1개", "30구 × 2개"] },
  // 두부: 15/15 실기기 모양 — 탭 없이 1개·4개 묶음 radio (5모면 4개 묶음 × 1 + 1개 × 1, 2026-12-11 섞어 담기)
  7015: { tabs: [], options: ["1개", "4개"] },
  // 두부: 1개 묶음 없이 2개·4개 — 섞지 않는다(나머지를 채울 수 없음)
  7016: { tabs: [], options: ["2개", "4개"] },
  // g 품목: 앞 크기가 저장한 1개의 양(1kg)과 같은 줄 (F3-44 15번 ⑤ — 지금과 같다)
  7013: { tabs: [], options: ["1kg × 1개", "1kg × 2개"] },
  // 크기 탭과 옵션 표 크기 줄이 함께 있음 (F3-62 4번): 탭이 이긴다 — 줄로 고르면 60구 × 1, 탭으로 고르면 30구 × 2
  7018: {
    tabs: [
      ["15구", ["15구 × 1개", "60구 × 1개"]],
      ["30구", ["30구 × 1개", "60구 × 1개"]],
    ],
    selected: "15구",
  },
};

const productId = /\/vp\/products\/(\d+)/.exec(location.pathname)?.[1] ?? "";
const params = new URLSearchParams(location.search);
const config = PRODUCTS[productId] ?? { tabs: [], options: [] };

window.__cart = [];
window.__marks = {
  tabPresses: 0,
  optionPresses: 0,
  bannerCloses: 0,
  goApp: 0,
  appOpen: 0,
  buyNow: 0,
  qty: 0,
  restock: 0,
};

// `?selected=1kg`: 저장할 때와 다른 탭이 골라진 채 열림 (F3-50 3번)
let selectedTab = params.get("selected") ?? config.selected ?? null;
let selectedOption = null;
let optionOpened = false;
let soldOut = null;
let itemNumber = 1;

const inputs = () =>
  Array.from(document.querySelectorAll(".product-quantity input"));
const visibleInput = () =>
  inputs().find((input) => input.offsetParent !== null);

function updateMinusButtons() {
  for (const set of document.querySelectorAll(".product-quantity > div")) {
    const input = set.querySelector("input");
    // 숨은 글자 "수량더하기"는 실제로는 빼기라 값 1에서 막힌다 (stack-v2 E.14.8 (마))
    for (const button of set.querySelectorAll("button")) {
      if (button.textContent.trim() === "수량더하기") {
        button.disabled = Number(input.value) <= 1;
      }
    }
  }
}

function resetQuantity() {
  for (const input of inputs()) input.value = "1";
  updateMinusButtons();
}

function optionNames() {
  if (config.tabs.length === 0) return config.options;
  return config.tabs.find(([name]) => name === selectedTab)?.[1] ?? [];
}

function renderOptions(list) {
  // 쿠팡처럼 옵션 노드를 새로 갈아 끼운다
  list.replaceChildren();
  const names = optionNames();
  // `?option=30구 × 1개`: 처음 열 때 그 옵션이 골라진 채 (F3-44 15번 ③). 탭을 누른 뒤에는 첫 옵션
  const opening = params.get("option");
  selectedOption =
    opening !== null && names.includes(opening) && !optionOpened
      ? opening
      : (names[0] ?? null);
  optionOpened = true;
  for (const name of names) {
    const option = document.createElement("div");
    option.className = `option-table-list__option${name === selectedOption ? " option-table-list__option--selected" : ""}`;
    option.innerHTML = `<div class="option-table-list__option-radio"></div><div class="option-table-list__option-name"></div><div class="option-table-list__option-info"><div class="option-table-list__option-price"><span>12,940원</span></div></div>`;
    option.querySelector(".option-table-list__option-name").textContent = name;
    option.addEventListener("click", () => {
      window.__marks.optionPresses += 1;
      selectedOption = name;
      for (const other of list.children) {
        other.classList.toggle(
          "option-table-list__option--selected",
          other === option,
        );
      }
      // 실제 쿠팡: 옵션을 고르면 수량 칸이 1로 돌아간다 (SB3-03 7번 확인)
      resetQuantity();
    });
    list.append(option);
  }
}

// 상품 이름 (h1): 상품마다·크기마다. `?name=…`은 처음 그린 이름을 바꾸고(다른 상품이 열림, F3-50 2번),
// `?noName=1`은 h1을 없앤다(이름을 읽지 못함, 4번). 이름 사이 공백·줄 바꿈은 맞추기(normalizeCoupangProductName)로 본다
let nameOverride = params.get("name");
function renderProductName() {
  const title = document.querySelector("h1.product-title");
  if (title === null) return;
  if (params.get("noName") === "1") {
    title.remove();
    return;
  }
  const name =
    nameOverride ??
    config.names?.[selectedTab] ??
    `  가짜 상품\n  ${productId}${selectedTab ? `, ${selectedTab}` : ""}  `;
  title.querySelector("span").textContent = name;
}

function renderProductNumber() {
  document.getElementById("product-number").textContent =
    `쿠팡상품번호: ${productId} - ${itemNumber}`;
}

function render() {
  const root = document.getElementById("product");
  if (config.tabs.length === 0 && config.options.length === 0) return;
  const table = document.createElement("div");
  table.className = "option-table-v2";
  table.innerHTML = `<div class="toggle-header"><span>중량 × 수량</span></div>`;
  if (config.tabs.length > 0) {
    const container = document.createElement("div");
    container.className = "tab-selector-container";
    container.innerHTML = `<div class="tab-selector tab-selector--TAB"><div class="tab-selector__tabbar"><div class="tab-selector__tab-list"></div></div></div>`;
    const tabList = container.querySelector(".tab-selector__tab-list");
    for (const [name] of config.tabs) {
      const tab = document.createElement("div");
      tab.className = `tab-selector__tab${name === selectedTab ? " tab-selector__tab--selected" : ""}`;
      tab.innerHTML = `<div class="tab-selector__tab-title"></div>`;
      tab.querySelector(".tab-selector__tab-title").textContent = name;
      tab.addEventListener("click", () => {
        window.__marks.tabPresses += 1;
        if (name === soldOut) return;
        // 골라짐이 먼저 바뀌고, 옵션 목록·품목 번호·수량은 조금 뒤에 같은 주소에서 다시 그려진다 (E.14.8 (나))
        setTimeout(() => {
          selectedTab = name;
          for (const other of tabList.children) {
            other.classList.toggle(
              "tab-selector__tab--selected",
              other === tab,
            );
          }
          setTimeout(() => {
            itemNumber += 1;
            renderOptions(list);
            renderProductNumber();
            nameOverride = null;
            renderProductName();
            resetQuantity();
          }, 150);
        }, 150);
      });
      tabList.append(tab);
    }
    table.append(container);
  }
  const wrap = document.createElement("div");
  wrap.className = "option-table-list";
  const list = document.createElement("div");
  list.className =
    "option-table-list__options option-table-list__options--SHORT_ATTR";
  wrap.append(list);
  table.append(wrap);
  renderOptions(list);
  root.append(table);
}

render();
renderProductNumber();
renderProductName();

// 수량 칸: 넣은 값에 따라 빼기 단추가 풀린다. revert=1이면 1보다 큰 값을 0.1초 뒤 1로 되돌린다 (쿠팡이 값을 받지 않음)
for (const input of inputs()) {
  input.addEventListener("input", () => {
    updateMinusButtons();
    if (params.get("revert") === "1" && Number(input.value) > 1) {
      setTimeout(() => {
        input.value = "1";
        updateMinusButtons();
      }, 100);
    }
    showLateBanner();
  });
}

// 누르면 안 되는 것들: 눌리면 센다
for (const element of document.querySelectorAll("[data-mark]")) {
  element.addEventListener("click", (event) => {
    event.preventDefault();
    window.__marks[element.dataset.mark] += 1;
  });
}

// 담기: 그때 보이는 칸의 값·골라진 탭·옵션을 가짜 장바구니에 넣고 담긴 말풍선을 잠시 보인다
document.querySelector(".prod-cart-btn").addEventListener("click", () => {
  window.__cart.push({
    product: productId,
    quantity: visibleInput()?.value ?? "",
    tab: selectedTab ?? "",
    option: selectedOption ?? "",
  });
  if (config.soldOutAfterCart !== undefined) soldOut = config.soldOutAfterCart;
  const popup = document.createElement("div");
  popup.className = "cart-popup";
  popup.innerHTML = `<p>상품이 장바구니에 담겼습니다.</p><a href="#cart">장바구니 바로가기 &gt;</a>`;
  document.body.append(popup);
  setTimeout(() => popup.remove(), 1_500);
});

// "쿠팡앱으로 보기" 덮개 (E.14.8 (아) 5번): banner=open(뜬 채 열림)·late(채우는 동안 늦게 뜸)·reopen(닫으면 다시 뜸)·stuck(X로 닫히지 않음)
const banner = document.getElementById("fullBanner");
const bannerMode = params.get("banner");
let lateShown = false;
function showBanner() {
  banner.style.display = "block";
  banner.className = "show";
}
function showLateBanner() {
  if (bannerMode !== "late" || lateShown) return;
  lateShown = true;
  setTimeout(showBanner, 300);
}
if (
  bannerMode === "open" ||
  bannerMode === "reopen" ||
  bannerMode === "stuck"
) {
  showBanner();
}
let closes = 0;
banner
  .querySelector(".close-banner-icon-button")
  .addEventListener("click", () => {
    window.__marks.bannerCloses += 1;
    closes += 1;
    if (bannerMode === "stuck") return;
    banner.style.display = "none";
    banner.className = "";
    if (bannerMode === "reopen" && closes === 1) setTimeout(showBanner, 200);
  });

// 품절 화면 (stack-v2 E.15.18 (바)). 근거는 심바 실기기 관찰(2026-12-11: 품절이면 "장바구니 담기"·구매 단추 자리에 "재입고 알림신청" 하나)과
// 받은 상품 HTML의 쿠팡 글자표뿐이다. 단추의 태그·클래스·수량 칸이 남는지는 받은 품절 화면 HTML이 없어 미확인 — 모양을 여럿 둔다.
// - 1: 수량 칸·담기·구매 단추가 없고 "재입고 알림신청" button 하나 (심바가 본 모양에 가장 가까움)
// - done: 이미 알림을 신청한 사람 — "재입고 알림신청 완료" a 하나
// - qty: 수량 칸은 남고 담기·구매 자리에 "재입고 알림신청" (칸이 남는 모양이어도 품절)
// - withCart: 담기·구매 단추가 그대로 있고 "재입고 알림신청"도 보임 (다른 옵션만 품절인 모양) → 품절 아님
// - hidden: 칸·담기·구매가 없고 "재입고 알림신청" 단추는 숨어 있음 → 품절 아님
// - text: 칸·담기·구매가 없고 "재입고 알림신청"은 단추가 아닌 안내 글과 스크립트 안 글자표에만 있음 → 품절 아님
const soldOutMode = params.get("soldOut");
if (soldOutMode !== null) {
  const box = document.querySelector(".button-box");
  const restock = (tag, text) => {
    const element = document.createElement(tag);
    element.className = "prod-restock-btn";
    element.dataset.mark = "restock";
    element.textContent = text;
    if (tag === "button") element.type = "button";
    if (tag === "a") element.href = "#restock";
    element.addEventListener("click", (event) => {
      event.preventDefault();
      window.__marks.restock += 1;
    });
    return element;
  };
  if (soldOutMode !== "withCart" && soldOutMode !== "qty") {
    document.querySelector(".product-quantity").remove();
  }
  if (soldOutMode === "withCart") {
    box.append(restock("button", "재입고 알림신청"));
  } else {
    box.replaceChildren();
    if (soldOutMode === "1" || soldOutMode === "qty") {
      box.append(restock("button", "재입고 알림신청"));
    } else if (soldOutMode === "done") {
      box.append(restock("a", "재입고 알림신청 완료"));
    } else if (soldOutMode === "hidden") {
      const hidden = restock("button", "재입고 알림신청");
      hidden.style.display = "none";
      box.append(hidden);
    } else if (soldOutMode === "text") {
      const note = document.createElement("p");
      note.textContent = "재입고 알림신청";
      box.append(note);
      const table = document.createElement("script");
      table.type = "application/json";
      table.textContent = JSON.stringify({
        "coupang.web.95296f": "재입고 알림신청",
        "coupang.web.baa51a": "바로구매",
      });
      document.body.append(table);
    }
  }
}
