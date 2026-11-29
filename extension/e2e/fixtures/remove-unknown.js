// 가짜 쿠팡 페이지의 스크립트: body에 모르는 요소가 붙으면 바로 지운다 (F2-28 6번 재현, 쿠팡이 화면을 다시 그리며 지우는 경우).
// 페이지 스스로는 계속 동작하는지 보려고 표시를 남긴다.
const known = new Set(Array.from(document.body.children));
new MutationObserver(() => {
  for (const child of Array.from(document.body.children)) {
    if (!known.has(child)) child.remove();
  }
  document.body.dataset.pageStillWorks = "yes";
}).observe(document.body, { childList: true });
document.body.dataset.pageStillWorks = "yes";
