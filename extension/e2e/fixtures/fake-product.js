// 가짜 상품 페이지가 상품 번호마다 다르게 군다 (F2-41 테스트, e2e/extension-test.ts의 FAKE_PRODUCT).
// 옵션 표·말풍선의 구조는 2026-12-01 심바 PC에서 실제 쿠팡 HTML을 받아 맞췄다 (coupang-product-page.html 머리말).
//   - 옵션 표: 받은 outerHTML(등심 상품)의 클래스·계층·이름·가격 그대로. 배송 배지 이미지는 쿠팡 주소를 부르지 않게 src를 뺐다.
//   - 말풍선: 심바가 Elements에서 손으로 옮긴 것이라 조금 다를 수 있다. 할인 "…담기 완료" 말풍선(9023)과 9020~9024의 변형은 받지 못해 가정한 모양이다.
// 담기가 되면 테스트 쪽(가짜 장바구니)에 상품 번호와 그때의 수량 칸 값을 알린다: 채운 수량대로 한 번씩 담겼는지 본다.
const productId = location.pathname.split("/")[3];
const input = document.querySelector('input[maxlength="6"]');
const cartButton = document.querySelector(".prod-cart-btn");
const cartBar = document.getElementById("cart-bar");

function mark(button) {
  button.dataset.pressed = "no";
  button.addEventListener("click", () => {
    button.dataset.pressed = "yes";
  });
  return button;
}

// 쿠팡 묶음 옵션 (2026-12-01 심바 PC에서 받은 outerHTML, 등심 상품). 중량 탭도 같은 클래스로 둔다 (확장이 건드리지 않는지 본다).
//   div.option-table-list__options.option-table-list__options--SHORT_ATTR
//     div.option-table-list__option(.option-table-list__option--selected)
//       div.option-table-list__option-radio
//       div.option-table-list__option-name ("4개")
//       div.option-table-list__option-info
//         div.option-table-list__option-price > span("47,260원") + span > div.option-table-list__option-delivery-badge-v2 > img
//         div ("4개 사면 4,500원 절약", 1개에는 없음)
// mode: 고르기가 어떻게 동작하는지 (실제 쿠팡에서 고르기가 안 된 원인 후보를 하나씩 흉내 낸다)
//   "option-click"(옵션에 click), "radio-click"(라디오 칸에만 click), "pointerdown"(옵션에 pointerdown만),
//   "replace"(고르면 목록 노드를 새로 갈아 끼움), "slow"(1.5초 뒤 고른 표시), "navigate"(고르면 같은 상품의 옵션 주소로 새로 읽음),
//   "none"(눌러도 골라지지 않음)
// onSelect: 고른 표시가 붙은 뒤 부른다 (고른 옵션 이름)

/** 받은 등심 옵션 표의 가격과 절약 문구. 그 밖의 이름(중량 탭, 모)은 1개 가격 */
const OPTION_PRICES = {
  "1개": ["12,940원", null],
  "2개": ["24,380원", "2개 사면 1,500원 절약"],
  "3개": ["35,820원", "3개 사면 3,000원 절약"],
  "4개": ["47,260원", "4개 사면 4,500원 절약"],
  "6개": ["70,140원", "6개 사면 7,500원 절약"],
};

function optionInfo(name) {
  const [priceText, saving] = OPTION_PRICES[name] ?? ["12,940원", null];
  const info = document.createElement("div");
  info.className = "option-table-list__option-info";
  const price = document.createElement("div");
  price.className = "option-table-list__option-price";
  const amount = document.createElement("span");
  amount.textContent = priceText;
  const badgeHolder = document.createElement("span");
  const badge = document.createElement("div");
  badge.className = "option-table-list__option-delivery-badge-v2";
  badge.dataset.testid = "wp-ui-biz-badge";
  const badgeImage = document.createElement("img");
  badgeImage.dataset.testid = "wp-ui-biz-badge-item";
  badgeImage.dataset.badgeId = "ROCKET_FRESH";
  badgeImage.alt = "";
  badge.append(badgeImage);
  badgeHolder.append(badge);
  price.append(amount, badgeHolder);
  info.append(price);
  if (saving !== null) {
    const note = document.createElement("div");
    note.className = "twc-mt-[6px] twc-text-[14px]/[17px] twc-text-[#008C00]";
    note.textContent = saving;
    info.append(note);
  }
  return info;
}

function optionTable(names, selected, mode = "option-click", onSelect) {
  const list = document.createElement("div");
  list.className =
    "option-table-list__options option-table-list__options--SHORT_ATTR";
  const render = (current) => {
    list.replaceChildren(
      ...names.map((name) => {
        const option = document.createElement("div");
        option.className = "option-table-list__option";
        if (name === current)
          option.classList.add("option-table-list__option--selected");
        const radio = document.createElement("div");
        radio.className = "option-table-list__option-radio";
        const label = document.createElement("div");
        label.className = "option-table-list__option-name";
        label.textContent = name;
        option.append(radio, label, optionInfo(name));
        const choose = () => {
          option.dataset.pressed = "yes";
          pressedOptions.push(name);
          if (mode === "none") return;
          if (mode === "navigate") {
            location.href = `${location.pathname}?vendorItemId=${names.indexOf(name) + 1}&opt=${encodeURIComponent(name)}`;
            return;
          }
          const select = () => {
            if (mode === "replace") {
              render(name);
            } else {
              for (const other of list.children) {
                other.classList.remove("option-table-list__option--selected");
              }
              option.classList.add("option-table-list__option--selected");
            }
            onSelect?.(name);
          };
          setTimeout(select, mode === "slow" ? 1500 : 200);
        };
        if (mode === "radio-click") radio.addEventListener("click", choose);
        else if (mode === "pointerdown")
          option.addEventListener("pointerdown", choose);
        else option.addEventListener("click", choose);
        return option;
      }),
    );
  };
  render(selected);
  document.querySelector("main").prepend(list);
  return list;
}

/** 눌린 옵션 이름 (테스트가 data-pressed와 함께 본다) */
const pressedOptions = [];

function selectedName(list) {
  return (
    list?.querySelector(
      ".option-table-list__option--selected .option-table-list__option-name",
    )?.textContent ?? ""
  );
}

let bundleList = null;
let weightList = null;

// 담은 뒤 말풍선 (2026-12-01 심바가 Elements에서 손으로 옮긴 HTML. 조금 다를 수 있다):
//   div.prod-order-notifier > svg.prod-order-notifier-close + p.prod-order-notifier-content + a.prod-order-notifier-link
const SVG_NS = "http://www.w3.org/2000/svg";

function notifierBox() {
  const popup = document.createElement("div");
  popup.className =
    "prod-order-notifier md:twc-absolute twc-fixed md:twc-left-[-30px] twc-left-[16px] twc-bottom-[74px] md:twc-bottom-[54px]";
  cartBar.before(popup);
  return popup;
}

function showAddedPopup() {
  const popup = notifierBox();
  const close = document.createElementNS(SVG_NS, "svg");
  close.setAttribute(
    "class",
    "prod-order-notifier-close twc-select-none twc-cursor-pointer",
  );
  close.setAttribute("width", "20");
  close.setAttribute("height", "20");
  close.setAttribute("viewBox", "0 0 20 20");
  const cross = document.createElementNS(SVG_NS, "path");
  // 받은 닫기 그림은 긴 path라 같은 × 모양을 짧게 그린다
  cross.setAttribute("d", "M4 4L16 16M16 4L4 16");
  cross.setAttribute("stroke", "#212B36");
  close.append(cross);
  const text = document.createElement("p");
  text.className = "prod-order-notifier-content";
  text.textContent = "상품이 장바구니에 담겼습니다.";
  const go = document.createElement("a");
  go.href = "//cart.coupang.com/cartView.pang";
  go.className = "prod-order-notifier-link";
  go.textContent = "장바구니 바로가기 >";
  popup.append(mark(close), text, mark(go));
}

const behavior = {
  // 다시 읽으면 값이 다르다: 채운 뒤 잠시 지나 쿠팡이 값을 되돌린 것처럼
  9001: () =>
    input.addEventListener("change", () => {
      setTimeout(() => {
        input.value = "3";
      }, 400);
    }),
  // 담기 실패 / 확인 없음: 눌러도 아무 일도 없다
  9002: () => cartButton.addEventListener("click", () => {}),
  // 옵션을 골라야 담기는 상품: 눌러도 담기지 않고 옵션을 고르라는 글만 뜬다
  9003: () =>
    cartButton.addEventListener("click", () => {
      const notice = document.createElement("p");
      notice.textContent = "옵션을 선택해 주세요.";
      cartBar.before(notice);
    }),
  // 담기 단추가 없다 (품절 등)
  9004: () => cartButton.remove(),
  // 담기 단추가 둘이다
  9006: () => cartBar.append(mark(cartButton.cloneNode(true))),
  // 수량 칸이 늦게 그려진다 (3초): 채우기 전에 멈추기·탭 닫기를 해 본다. 담기는 보통 상품처럼 된다
  9007: () => {
    const holder = input.parentElement;
    input.remove();
    setTimeout(() => holder.prepend(input), 3000);
    addNormally();
  },
};

// 아래 9020~9024 말풍선 변형은 받은 HTML이 없어 가정한 모양이다 (그릇만 받은 말풍선과 같은 클래스)
function popupBox() {
  return notifierBox();
}

function button(text, label) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = text;
  if (label !== undefined) element.setAttribute("aria-label", label);
  return mark(element);
}

// 말풍선 변형 (2026-11-30 심바 PC: 문구가 늘 같지 않고 금방 닫힌다)
const popups = {
  // 처음부터 숨어 있다가(hidden) 보이게만 바뀐다
  9020: () => {
    const popup = popupBox();
    popup.hidden = true;
    popup.append(
      document.createTextNode("상품이 장바구니에 담겼습니다."),
      button("장바구니 바로가기 >"),
    );
    return () => {
      popup.hidden = false;
    };
  },
  // 문구가 여러 요소와 줄바꿈으로 나뉜다
  9021: () => () => {
    const popup = popupBox();
    const strong = document.createElement("strong");
    strong.textContent = "장바구니에";
    popup.append(
      document.createTextNode("상품이 "),
      strong,
      document.createTextNode("\n   담겼습니다."),
    );
  },
  // 늦게 투명하게 생겼다가 서서히 보인다
  9022: () => () => {
    setTimeout(() => {
      const popup = popupBox();
      popup.style.opacity = "0";
      popup.textContent = "상품이 장바구니에 담겼습니다.";
      setTimeout(() => {
        popup.style.opacity = "1";
      }, 1500);
    }, 1000);
  },
  // 할인 말풍선: "담기 완료" + 카운트다운 + "장바구니 가기", 1초 뒤 닫힌다
  9023: () => () => {
    const popup = popupBox();
    const text = document.createElement("p");
    text.textContent = "1,950원 할인받고 담기 완료";
    const timer = document.createElement("p");
    timer.textContent = "할인 종료 04:28:32";
    popup.append(button("×", "닫기"), text, timer, button("장바구니 가기"));
    setTimeout(() => popup.remove(), 1000);
  },
  // 문구 없이 "장바구니 가기" 단추만, 0.4초 뒤 닫힌다
  9024: () => () => {
    const popup = popupBox();
    popup.append(button("장바구니 가기"));
    setTimeout(() => popup.remove(), 400);
  },
};

function addNormally(show = showAddedPopup) {
  cartButton.addEventListener("click", () => {
    const params = new URLSearchParams({
      product: productId,
      quantity: input.value,
      option: selectedName(bundleList),
      weight: selectedName(weightList),
    });
    fetch(`/__jipbap-e2e/cart?${params}`, { method: "POST" }).then(() =>
      setTimeout(show, 300),
    );
  });
}

// 묶음 옵션이 있는 상품 (중량 탭 1kg·200g과 함께)
const COUNT_NAMES = ["1개", "2개", "3개", "4개", "6개"];
const bundleProducts = {
  9010: { names: COUNT_NAMES, mode: "option-click" },
  9011: { names: COUNT_NAMES, mode: "none" },
  9012: { names: COUNT_NAMES, mode: "radio-click" },
  9013: { names: COUNT_NAMES, mode: "pointerdown" },
  9014: { names: COUNT_NAMES, mode: "replace" },
  9015: { names: COUNT_NAMES, mode: "slow" },
  9016: { names: COUNT_NAMES, mode: "navigate" },
  // 옵션 표가 1.5초 늦게 그려진다 (수량 칸은 바로 있다)
  9017: { names: COUNT_NAMES, mode: "option-click", lateMs: 1500 },
  // 품목 단위 묶음: 두부처럼 "모", 그리고 1·2개만 있는 상품 (n이 짝수면 2 × n/2)
  9018: { names: ["1모", "2모"], mode: "option-click" },
  9019: { names: ["1개", "2개"], mode: "option-click" },
  // 2개 이상 묶음을 고르면 칸에 넣은 1보다 큰 값을 0.1초 뒤 1로 되돌린다 (쿠팡이 이러는지는 미확인.
  // 쿠팡이 값을 받지 않으면 확장이 다시 읽기에서 멈추는지 본다)
  9025: { names: COUNT_NAMES, mode: "option-click", onSelect: "revert" },
  // 실제 쿠팡 단추 그대로 (아래 syncLabeledPlus): 처음 값 1, 옵션을 고르면 값이 1로 돌아간다. 넣은 값은 그대로 받는다
  9027: { names: COUNT_NAMES, mode: "option-click", onSelect: "reset" },
};

// 쿠팡 수량 단추 (2026-12-09 받은 HTML 세 개, docs/stack-v2.md E.14.8 (마)): 숨은 글자가 아이콘과 반대라
// 글자 "수량더하기" 단추가 실제로는 빼기(icon-minus)이고, 값이 1 이하면 disabled다 (한도가 아니다). 9027이 이대로 군다
const labeledPlus = Array.from(document.querySelectorAll("button")).find(
  (button) => button.textContent.trim() === "수량더하기",
);
function syncLabeledPlus() {
  labeledPlus.disabled = Number(input.value) <= 1;
}
/** 9025: 1보다 큰 값을 넣으면 되돌리나 (2개 이상 묶음을 고른 뒤) */
let revertsOverOne = false;
input.addEventListener("input", () => {
  if (revertsOverOne && Number(input.value) > 1) {
    setTimeout(() => {
      input.value = "1";
    }, 100);
  }
});
const bundleProduct = bundleProducts[productId];
if (bundleProduct !== undefined) {
  const opt = new URLSearchParams(location.search).get("opt");
  const build = () => {
    weightList = optionTable(["1kg", "200g"], "1kg");
    bundleList = optionTable(
      bundleProduct.names,
      opt ?? bundleProduct.names[0],
      bundleProduct.mode,
      bundleProduct.onSelect === "revert"
        ? (name) => {
            revertsOverOne = name !== "1개";
            if (revertsOverOne) input.value = "1";
          }
        : bundleProduct.onSelect === "reset"
          ? () => {
              input.value = "1";
              syncLabeledPlus();
            }
          : undefined,
    );
  };
  if (bundleProduct.onSelect === "reset") {
    input.value = "1";
    syncLabeledPlus();
    input.addEventListener("input", syncLabeledPlus);
  }
  if (bundleProduct.lateMs === undefined) build();
  else setTimeout(build, bundleProduct.lateMs);
}

if (behavior[productId] !== undefined) behavior[productId]();
else if (popups[productId] !== undefined) addNormally(popups[productId]());
else addNormally();
