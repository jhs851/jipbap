// 가짜 상품 페이지가 상품 번호마다 다르게 군다 (F2-41 테스트, e2e/extension-test.ts의 FAKE_PRODUCT).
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

// 쿠팡 묶음 옵션 (2026-11-30 심바 PC에서 받은 구조). 중량 탭도 같은 클래스로 둔다 (확장이 건드리지 않는지 본다).
// mode: 고르기가 어떻게 동작하는지 (실제 쿠팡에서 고르기가 안 된 원인 후보를 하나씩 흉내 낸다)
//   "option-click"(옵션에 click), "radio-click"(라디오 칸에만 click), "pointerdown"(옵션에 pointerdown만),
//   "replace"(고르면 목록 노드를 새로 갈아 끼움), "slow"(1.5초 뒤 고른 표시), "navigate"(고르면 같은 상품의 옵션 주소로 새로 읽음),
//   "none"(눌러도 골라지지 않음)
function optionTable(names, selected, mode = "option-click") {
  const list = document.createElement("div");
  list.className = "option-table-list__options";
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
        const price = document.createElement("div");
        price.className = "option-table-list__option-price";
        const priceText = document.createElement("span");
        priceText.textContent = "40,170원";
        price.append(priceText);
        option.append(radio, label, price);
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
              return;
            }
            for (const other of list.children) {
              other.classList.remove("option-table-list__option--selected");
            }
            option.classList.add("option-table-list__option--selected");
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

function showAddedPopup() {
  const popup = document.createElement("div");
  popup.className = "fake-cart-popup";
  const text = document.createElement("p");
  text.textContent = "상품이 장바구니에 담겼습니다.";
  const go = document.createElement("button");
  go.type = "button";
  go.textContent = "장바구니 바로가기 >";
  const close = document.createElement("button");
  close.type = "button";
  close.setAttribute("aria-label", "닫기");
  close.textContent = "×";
  popup.append(close, text, go);
  mark(go);
  mark(close);
  cartBar.before(popup);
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

function popupBox() {
  const popup = document.createElement("div");
  popup.className = "fake-cart-popup";
  cartBar.before(popup);
  return popup;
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
};
const bundleProduct = bundleProducts[productId];
if (bundleProduct !== undefined) {
  const opt = new URLSearchParams(location.search).get("opt");
  const build = () => {
    weightList = optionTable(["1kg", "200g"], "1kg");
    bundleList = optionTable(
      bundleProduct.names,
      opt ?? bundleProduct.names[0],
      bundleProduct.mode,
    );
  };
  if (bundleProduct.lateMs === undefined) build();
  else setTimeout(build, bundleProduct.lateMs);
}

if (behavior[productId] !== undefined) behavior[productId]();
else if (popups[productId] !== undefined) addNormally(popups[productId]());
else addNormally();
