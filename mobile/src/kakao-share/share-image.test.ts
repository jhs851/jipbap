import { shareImageNameOf } from "./share-image";

// tickets-v3 F3-75 13번 2), design-v3 62.4 고르는 순서·우선순위 표

describe("62.4 여러 낱말이 겹칠 때의 예 (표 그대로)", () => {
  it.each([
    ["닭가슴살 샐러드", "salad"],
    ["연어 포케", "salad"],
    ["스테이크 샐러드", "salad"],
    ["차돌박이 샐러드", "salad"],
    ["미트볼 + 밥", "default"],
    ["김치볶음밥", "rice"],
    ["김치찌개 + 밥", "stew"],
    ["오징어볶음 + 밥", "stirfry"],
    ["해물볶음우동", "noodle"],
    ["갈비찜", "stew"],
    ["된장찌개 + 제육볶음 + 밥", "stew"],
    ["탕수육 + 짜장면", "noodle"],
    ["차돌박이 숙주볶음 + 밥", "stirfry"],
    ["차돌박이 계란밥", "rice"],
    ["소고기 등심 + 밥", "grill"],
    ["목살 김치찌개 + 밥", "stew"],
    ["삼겹살 수육", "default"],
    ["보쌈 + 밥", "default"],
    ["간장 계란밥", "rice"],
    ["새우 + 두부 + 밥", "default"],
    ["현미밥", "default"],
  ] as const)("%s → %s", (name, image) => {
    expect(shareImageNameOf(name)).toBe(image);
  });
});

describe("62.4 시드 레시피 확인 (db/seed/recipes.ts 점심·저녁 12개 이름)", () => {
  it.each([
    ["소고기 등심 + 밥", "grill"],
    ["소고기 안심 + 밥", "grill"],
    ["제육볶음 + 밥", "stirfry"],
    ["오징어볶음 + 밥", "stirfry"],
    ["차돌박이 숙주볶음 + 밥", "stirfry"],
    ["두부 김치찌개 + 밥", "stew"],
    ["돼지 목살 구이 + 밥", "grill"],
    ["새우 볶음 + 밥", "stirfry"],
    ["연어 구이 + 밥", "grill"],
    ["새우 + 두부 + 밥", "default"],
    ["대구 구이 + 밥", "grill"],
    ["닭가슴살 스테이크 + 밥", "grill"],
  ] as const)("%s → %s", (name, image) => {
    expect(shareImageNameOf(name)).toBe(image);
  });
});

describe("62.4 순위마다 낱말 하나 (지어낸 메뉴 이름)", () => {
  it.each([
    ["1 salad", "그린 샐러디", "salad"],
    ["2 rice", "버섯 리조또", "rice"],
    ["3 noodle", "잔치국수", "noodle"],
    ["4 stew", "버섯 전골", "stew"],
    ["5 stirfry", "간장 잡채", "stirfry"],
    ["6 grill", "숯불 닭", "grill"],
    ["7 rice", "콩나물밥", "rice"],
    ["8 grill", "항정살 + 밥", "grill"],
    ["낱말 없음", "가지 무침", "default"],
  ] as const)("%s: %s → %s", (_, name, image) => {
    expect(shareImageNameOf(name)).toBe(image);
  });
});

describe("62.4 0순위 제외", () => {
  it("탕수육은 '탕'이 들어도 찌개가 아니다. 조각이 통째로 빠져 다음 조각도 없으면 default", () => {
    expect(shareImageNameOf("탕수육")).toBe("default");
  });

  it("제외 낱말과 다른 요리 낱말이 한 조각에 있으면 default (수육국밥)", () => {
    expect(shareImageNameOf("수육국밥")).toBe("default");
  });

  it("제외 조각 뒤의 조각으로 정한다", () => {
    expect(shareImageNameOf("보쌈 + 김치찌개 + 밥")).toBe("stew");
  });
});

describe("62.4 우선순위 (두 종류 낱말이 한 조각에)", () => {
  it.each([
    ["1 > 6", "스테이크 샐러드", "salad"],
    ["2 > 5", "새우 볶음밥", "rice"],
    ["2 > 3", "짜장밥", "rice"],
    ["3 > 4", "얼큰 국수", "noodle"],
    ["4 > 6", "갈비탕", "stew"],
    ["5 > 8", "목살 불고기", "stirfry"],
    ["6 > 7", "갈비밥", "grill"],
    ["7 > 8", "삼겹살 김치밥", "rice"],
    ["볼만으로는 샐러드가 아니다", "미트볼 스파게티", "noodle"],
  ] as const)("%s: %s → %s", (_, name, image) => {
    expect(shareImageNameOf(name)).toBe(image);
  });
});

describe("62.4 곁들인 밥", () => {
  it.each([
    "밥",
    "현미밥",
    "흰밥",
    "쌀밥",
    "잡곡밥",
    "공깃밥",
    "공기밥",
    "즉석밥",
    "햇반",
  ])("조각 전체가 %s이면 건너뛴다 (그 조각만 있으면 default)", (rice) => {
    expect(shareImageNameOf(`가지무침 + ${rice}`)).toBe("default");
    expect(shareImageNameOf(rice)).toBe("default");
  });

  it("곁들인 밥이 앞에 와도 건너뛰고 뒤 조각으로 정한다", () => {
    expect(shareImageNameOf("밥 + 된장찌개")).toBe("stew");
  });

  it("조각 전체가 곁들인 밥이 아니면 7순위 밥으로 잡는다", () => {
    expect(shareImageNameOf("햇반 덮어 먹는 계란밥")).toBe("rice");
  });
});

describe("62.4 고르는 순서 2·3 (공백·영문·조각)", () => {
  it("띄어쓰기·줄바꿈·탭·전각 공백을 지운 뒤 낱말을 댄다", () => {
    expect(shareImageNameOf("김치 찌 개")).toBe("stew");
    expect(shareImageNameOf("차돌\n박이\t+　밥")).toBe("grill");
    expect(shareImageNameOf("현 미 밥")).toBe("default");
  });

  it("영문은 소문자로 바꿔 댄다", () => {
    expect(shareImageNameOf("Tomato PASTA")).toBe("noodle");
    expect(shareImageNameOf("Udon Noodle")).toBe("noodle");
  });

  it("빈 조각은 버린다", () => {
    expect(shareImageNameOf("+ + 제육볶음 ++ 밥 +")).toBe("stirfry");
    expect(shareImageNameOf("+")).toBe("default");
  });
});
