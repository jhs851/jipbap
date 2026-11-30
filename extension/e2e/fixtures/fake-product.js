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

function addNormally() {
  cartButton.addEventListener("click", () => {
    fetch(`/__jipbap-e2e/cart?product=${productId}&quantity=${input.value}`, {
      method: "POST",
    }).then(() => setTimeout(showAddedPopup, 300));
  });
}

if (behavior[productId] !== undefined) behavior[productId]();
else addNormally();
