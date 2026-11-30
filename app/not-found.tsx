/**
 * 없는 주소로 들어왔을 때 (docs/design.md 1.1). v1 웹 화면이 있던 주소는 안내 화면으로 간다 (next.config.ts rewrites, design-v2 23.1).
 * 웹 화면을 걷어내 갈 화면이 없으므로 v1의 "식단 화면으로 가기" 단추는 뺐다 (23.2 "다른 화면으로 가는 링크는 없다").
 */
export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <h1 className="text-title">페이지를 찾을 수 없습니다</h1>
      <p className="text-body text-ink-muted">
        주소가 바뀌었거나 없는 화면입니다.
      </p>
    </div>
  );
}
