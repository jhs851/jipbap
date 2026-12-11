/**
 * F3-30 5번 (design-v3 49.5, decisions 322행): 앱이 먼저 다시 계산을 권하지 않는다.
 * 다시 계산은 몸 정보 화면에서 사람이 누를 때만이다. 식단·장보기·레시피 화면, 위젯, 일요일 알림 쪽 코드가
 * - 몸 정보·몸무게 기록 코드를 가져오지 않고 (오래된 몸무게·다시 계산 값을 알 길이 없다)
 * - 다시 계산을 권하는 글자를 갖지 않는다 (주석은 빼고 본다)
 * 설정 첫 화면의 몸 정보 칸(48.1)은 오래됨 배지가 없음을 body-entrance-row가 맡는다 (라벨은 ① 상태로만 정한다).
 */
// 앱 tsconfig에는 Node 타입이 없어 이 테스트가 쓰는 만큼만 적는다 (Jest는 Node에서 돈다)
declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = require("node:fs") as {
  readdirSync: (path: string) => string[];
  readFileSync: (path: string, encoding: "utf8") => string;
  statSync: (path: string) => { isDirectory: () => boolean };
};
const { join, relative } = require("node:path") as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

const SRC = join(__dirname, "..");

/** 49.5 표의 자리: 식단(초안 카드 포함)·장보기·레시피 화면, 위젯, 일요일 알림 */
const PLACES = ["plan", "shopping", "recipes", "widget", "notifications"];

/** 권하는 글자: "다시 계산", "기준을 다시", "몸무게를 넣" 같은 말 */
const PROMPT = /다시 계산|기준을 다시|몸무게를 넣|오래된 몸무게/;

/**
 * 몸 정보 기준이 아니라 레시피 영양 칸의 다시 계산을 말하는 파일 (design-v3 58.7-5: 분량을 채우면 영양 칸을 다시 계산).
 * 몸 정보·몸무게 기록 코드를 가져오지 않는 것은 그대로 본다.
 */
const NUTRITION_RECALC = ["recipes/blank-amount-messages.ts"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name)) return [];
    return [path];
  });
}

/** 주석을 뺀 코드 (블록 주석, 줄 주석. 글자 안의 //는 주소 정도라 거칠게 빼도 된다) */
function withoutComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

describe("F3-30 5번: 다시 계산을 먼저 권하는 자리가 없다 (49.5)", () => {
  const files = PLACES.flatMap((place) => sourceFiles(join(SRC, place)));

  it("살펴볼 파일이 있다 (검사가 헛돌지 않음)", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it.each(files.map((file) => [relative(SRC, file), file]))(
    "%s는 몸 정보·몸무게 기록 코드를 가져오지 않고 권하는 글자가 없다",
    (name, file) => {
      const code = withoutComments(readFileSync(file, "utf8"));
      expect(code).not.toMatch(
        /from "\.\.\/(\.\.\/)?(body-profile|weight-records)\//,
      );
      if (!NUTRITION_RECALC.includes(name)) expect(code).not.toMatch(PROMPT);
    },
  );
});
