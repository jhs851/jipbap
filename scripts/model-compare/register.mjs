// compare.ts를 Next 밖(node)에서 돌리기 위한 resolve 훅: node --import ./scripts/model-compare/register.mjs
// `server-only`는 빈 모듈로, 확장자 없는 `next/*`는 `.js`로 찾는다. 저장소의 다른 실행에는 영향이 없다.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { url: "data:text/javascript,export{}", shortCircuit: true };
    }
    if (specifier.startsWith("next/") && !specifier.endsWith(".js")) {
      try {
        return nextResolve(specifier, context);
      } catch {
        return nextResolve(`${specifier}.js`, context);
      }
    }
    return nextResolve(specifier, context);
  },
});
