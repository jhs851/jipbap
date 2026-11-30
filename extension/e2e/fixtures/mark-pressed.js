// 가짜 상품 페이지: 수량 버튼이 눌리면 표시를 남긴다. 확장이 쿠팡 버튼을 누르지 않는지 본다 (F2-39 2번).
for (const button of document.querySelectorAll("button")) {
  button.addEventListener("click", () => {
    button.dataset.pressed = "yes";
  });
}
