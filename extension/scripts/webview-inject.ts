/**
 * 앱 웹뷰 주입 생성 파일을 다시 쓴다 (F3-46 2번). `pnpm --filter extension webview:inject`.
 * 순수 모듈이나 src/webview/를 고치면 돌리고, 바뀐 생성 파일을 같은 커밋에 넣는다.
 */
import { writeFileSync } from "node:fs";
import {
  buildGeneratedFile,
  GENERATED_PATHS,
  type InjectKind,
} from "../src/webview/build-inject.ts";

for (const kind of ["cart", "save"] as const satisfies InjectKind[]) {
  writeFileSync(GENERATED_PATHS[kind], await buildGeneratedFile(kind));
  console.log(`${kind}: ${GENERATED_PATHS[kind]}`);
}
