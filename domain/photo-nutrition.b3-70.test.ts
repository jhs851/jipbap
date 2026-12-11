import { describe, expect, it } from "vitest";
import {
  type PhotoNutritionModelOutput,
  photoNutritionResultOf,
  sniffPhotoMediaType,
  stripPhotoMetadata,
} from "./photo-nutrition.ts";

// 묶음 바 B3-70 사진 판독의 순수 규칙 (docs/api-v3.md 15장, design-v3 60.0-3·60.4·60.5).
// AI 답은 고정 값이다. 실제 AI·실제 포장지 사진 확인은 api-v3 15.7 목록(심바 허락 뒤).

const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const has = (haystack: Uint8Array, needle: number[]) =>
  Buffer.from(haystack).includes(Buffer.from(needle));

/** 길이 칸이 든 JPEG 묶음 하나. */
function segment(marker: number, payload: number[]): number[] {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}

/** PNG 덩이 하나 (CRC는 검사하지 않으므로 0). */
function chunk(type: string, payload: number[]): number[] {
  const length = payload.length;
  return [
    (length >>> 24) & 0xff,
    (length >>> 16) & 0xff,
    (length >>> 8) & 0xff,
    length & 0xff,
    ...ascii(type),
    ...payload,
    0,
    0,
    0,
    0,
  ];
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const GPS = ascii("GPS 37.5665N 126.9780E");
const SCAN = [0x12, 0x34, 0xff, 0x00, 0x56];

const JPEG = bytes(
  0xff,
  0xd8,
  ...segment(0xe0, ascii("JFIF\0")),
  ...segment(0xe1, [...ascii("Exif\0\0"), ...GPS]),
  ...segment(0xed, ascii("Photoshop 3.0 IPTC")),
  ...segment(0xfe, ascii("comment")),
  ...segment(0xe2, ascii("ICC_PROFILE")),
  ...segment(0xdb, [0, 1, 2]),
  ...segment(0xda, [3, 4]),
  ...SCAN,
  0xff,
  0xd9,
);

const PNG = bytes(
  ...PNG_SIGNATURE,
  ...chunk("IHDR", Array(13).fill(1)),
  ...chunk("eXIf", GPS),
  ...chunk("tEXt", ascii("Comment\0hi")),
  ...chunk("iTXt", ascii("XML:com.adobe.xmp\0")),
  ...chunk("zTXt", ascii("x\0\0")),
  ...chunk("IDAT", [9, 8, 7]),
  ...chunk("IEND", []),
);

describe("B3-70 1번: 사진 형식은 파일 서명으로 본다", () => {
  it("JPEG·PNG를 알아보고, 그 밖(GIF·HEIC·빈 것)은 null", () => {
    expect(sniffPhotoMediaType(JPEG)).toBe("image/jpeg");
    expect(sniffPhotoMediaType(PNG)).toBe("image/png");
    expect(sniffPhotoMediaType(bytes(...ascii("GIF89a")))).toBeNull();
    expect(
      sniffPhotoMediaType(bytes(0, 0, 0, 0x18, ...ascii("ftypheic"))),
    ).toBeNull();
    expect(sniffPhotoMediaType(bytes())).toBeNull();
  });
});

describe("B3-70: AI로 보내기 전에 사진 정보(위치 등)를 뗀다 (design-v3 60.2)", () => {
  it("JPEG: APP1(Exif·GPS)·APP13·주석을 떼고, JFIF·ICC·표·그림 데이터는 그대로", () => {
    const stripped = stripPhotoMetadata(JPEG, "image/jpeg");
    expect(stripped).not.toBeNull();
    const out = stripped as Uint8Array;
    expect(has(out, GPS)).toBe(false);
    expect(has(out, ascii("Exif"))).toBe(false);
    expect(has(out, ascii("Photoshop"))).toBe(false);
    expect(has(out, ascii("comment"))).toBe(false);
    expect(has(out, ascii("JFIF"))).toBe(true);
    expect(has(out, ascii("ICC_PROFILE"))).toBe(true);
    expect(has(out, [...segment(0xda, [3, 4]), ...SCAN, 0xff, 0xd9])).toBe(
      true,
    );
    expect(sniffPhotoMediaType(out)).toBe("image/jpeg");
  });

  it("PNG: eXIf·tEXt·iTXt·zTXt를 떼고 IHDR·IDAT·IEND는 그대로", () => {
    const out = stripPhotoMetadata(PNG, "image/png") as Uint8Array;
    expect(has(out, GPS)).toBe(false);
    expect(has(out, ascii("eXIf"))).toBe(false);
    expect(has(out, ascii("tEXt"))).toBe(false);
    expect(has(out, ascii("iTXt"))).toBe(false);
    expect(has(out, ascii("zTXt"))).toBe(false);
    expect(Buffer.from(out)).toEqual(
      Buffer.from(
        bytes(
          ...PNG_SIGNATURE,
          ...chunk("IHDR", Array(13).fill(1)),
          ...chunk("IDAT", [9, 8, 7]),
          ...chunk("IEND", []),
        ),
      ),
    );
  });

  it("정보가 없는 사진은 바이트가 그대로다", () => {
    const plain = bytes(
      0xff,
      0xd8,
      ...segment(0xe0, ascii("JFIF\0")),
      ...segment(0xda, [1]),
      ...SCAN,
    );
    expect(
      Buffer.from(stripPhotoMetadata(plain, "image/jpeg") as Uint8Array),
    ).toEqual(Buffer.from(plain));
  });

  it("깨진 사진(길이가 넘침, 표시가 아님, SOS·IEND 없음)은 null — 보낼 수 없는 사진", () => {
    expect(
      stripPhotoMetadata(
        bytes(0xff, 0xd8, 0xff, 0xe1, 0x00, 0x40, 1),
        "image/jpeg",
      ),
    ).toBeNull();
    expect(
      stripPhotoMetadata(bytes(0xff, 0xd8, 0x00, 0x00), "image/jpeg"),
    ).toBeNull();
    expect(
      stripPhotoMetadata(
        bytes(0xff, 0xd8, ...segment(0xe0, [1])),
        "image/jpeg",
      ),
    ).toBeNull();
    expect(
      stripPhotoMetadata(
        bytes(...PNG_SIGNATURE, ...chunk("IHDR", [1, 2])),
        "image/png",
      ),
    ).toBeNull();
    expect(
      stripPhotoMetadata(
        bytes(...PNG_SIGNATURE, 0, 0, 0, 0x40, ...ascii("IDAT"), 1),
        "image/png",
      ),
    ).toBeNull();
  });
});

/** AI 답 한 벌. 기본은 "100 g" 기준 표. */
function output(
  overrides: Partial<PhotoNutritionModelOutput> = {},
): PhotoNutritionModelOutput {
  return {
    isNutritionLabel: true,
    kcal: 120,
    carbG: 3,
    proteinG: 24,
    fatG: 1.5,
    basisText: "100 g",
    basisWeightAmount: 100,
    basisWeightUnit: "g",
    basisCountAmount: null,
    basisCountUnit: null,
    ...overrides,
  };
}

const READ = { kcal: 120, proteinG: 24, carbG: 3, fatG: 1.5 };

describe("B3-70 3번·design 60.0-3: 기준 환산은 서버가, 같은 종류끼리만", () => {
  it("같은 기준 (100 g → g): 그대로, values = 읽은 값", () => {
    expect(photoNutritionResultOf(output(), "g")).toEqual({
      ok: true,
      result: "read",
      read: READ,
      label: { text: "100 g", weight: { amount: 100, unit: "g" }, count: null },
      ingredientBasis: { amount: 100, unit: "g" },
      conversion: "same",
      values: READ,
    });
  });

  it("같은 기준 (100 ml → ml, 올리브유 라벨 꼴)", () => {
    const result = photoNutritionResultOf(
      output({
        kcal: 824,
        carbG: 0,
        proteinG: 0,
        fatG: 92,
        basisText: "100 ml",
        basisWeightAmount: 100,
        basisWeightUnit: "ml",
      }),
      "ml",
    );
    expect(result).toMatchObject({
      conversion: "same",
      values: { kcal: 824, carbG: 0, proteinG: 0, fatG: 92 },
      ingredientBasis: { amount: 100, unit: "ml" },
    });
  });

  it("바꿔 넣음 (1회 제공량 30 g → g 100 g당): 읽은 값 × 100/30, 소수 둘째 자리", () => {
    const result = photoNutritionResultOf(
      output({
        basisText: "1회 제공량(1스쿱 30 g)",
        basisWeightAmount: 30,
        basisCountAmount: 1,
        basisCountUnit: "스쿱",
      }),
      "g",
    );
    expect(result).toEqual({
      ok: true,
      result: "read",
      read: READ,
      label: {
        text: "1회 제공량(1스쿱 30 g)",
        weight: { amount: 30, unit: "g" },
        count: { amount: 1, unit: "스쿱" },
      },
      ingredientBasis: { amount: 100, unit: "g" },
      conversion: "converted",
      values: { kcal: 400, proteinG: 80, carbG: 10, fatG: 5 },
    });
  });

  it("같은 낱개 (1회 제공량 1스쿱 → 스쿱, 단백질 파우더 라벨 꼴): 그대로", () => {
    const result = photoNutritionResultOf(
      output({
        basisText: "1회 제공량(1스쿱 30 g)",
        basisWeightAmount: 30,
        basisCountAmount: 1,
        basisCountUnit: "스쿱",
      }),
      "스쿱",
    );
    expect(result).toMatchObject({
      conversion: "same",
      values: READ,
      ingredientBasis: { amount: 1, unit: "스쿱" },
    });
  });

  it("같은 낱개 여러 개 (2개 기준 → 개 1개당): 나눈다", () => {
    expect(
      photoNutritionResultOf(
        output({
          kcal: 151,
          basisText: "2개(100 g)",
          basisCountAmount: 2,
          basisCountUnit: "개",
        }),
        "개",
      ),
    ).toMatchObject({
      conversion: "converted",
      values: { kcal: 75.5, proteinG: 12, carbG: 1.5, fatG: 0.75 },
    });
  });

  it("총내용량 1봉지 → 봉: '봉지'는 '봉'으로 본다", () => {
    expect(
      photoNutritionResultOf(
        output({
          basisText: "총 내용량(1봉지 210 g)",
          basisWeightAmount: 210,
          basisCountAmount: 1,
          basisCountUnit: "봉지",
        }),
        "봉",
      ),
    ).toMatchObject({ conversion: "same", values: READ });
  });

  it("두부 라벨 꼴 (총 내용량 300 g → 모): 낱개가 없으면 바꿀 수 없고 g으로 고르면 채울 수 있다", () => {
    expect(
      photoNutritionResultOf(
        output({
          basisText: "총 내용량(300 g)",
          basisWeightAmount: 300,
        }),
        "모",
      ),
    ).toEqual({
      ok: true,
      result: "read",
      read: READ,
      label: {
        text: "총 내용량(300 g)",
        weight: { amount: 300, unit: "g" },
        count: null,
      },
      ingredientBasis: { amount: 1, unit: "모" },
      conversion: "not_convertible",
      values: null,
      fillableUnit: "g",
    });
  });

  it("무게 ↔ 부피는 바꾸지 않는다: 표 100 ml, 재료 g → 못 바꿈, ml로 고르면 채움", () => {
    expect(
      photoNutritionResultOf(
        output({ basisText: "100 ml", basisWeightUnit: "ml" }),
        "g",
      ),
    ).toMatchObject({
      conversion: "not_convertible",
      values: null,
      fillableUnit: "ml",
    });
    expect(photoNutritionResultOf(output(), "ml")).toMatchObject({
      conversion: "not_convertible",
      fillableUnit: "g",
    });
  });

  it("낱개끼리 다르면(표 1봉, 재료 개) 못 바꿈이고 단위 권유 없음", () => {
    expect(
      photoNutritionResultOf(
        output({
          basisText: "1봉",
          basisWeightAmount: null,
          basisWeightUnit: null,
          basisCountAmount: 1,
          basisCountUnit: "봉",
        }),
        "개",
      ),
    ).toMatchObject({
      conversion: "not_convertible",
      values: null,
      fillableUnit: null,
    });
  });

  it("현미밥 라벨 꼴 (1회 제공량 1개(210 g) → g): 바꿔 넣음", () => {
    expect(
      photoNutritionResultOf(
        output({
          kcal: 315,
          carbG: 68,
          proteinG: 6,
          fatG: 2.1,
          basisText: "1회 제공량 1개(210 g)",
          basisWeightAmount: 210,
          basisCountAmount: 1,
          basisCountUnit: "개",
        }),
        "g",
      ),
    ).toMatchObject({
      read: { kcal: 315, carbG: 68, proteinG: 6, fatG: 2.1 },
      conversion: "converted",
      values: { kcal: 150, carbG: 32.38, proteinG: 2.86, fatG: 1 },
    });
  });

  it("응답의 read는 AI가 읽은 숫자 그대로다(서버가 반올림·환산하지 않음)", () => {
    const result = photoNutritionResultOf(
      output({ kcal: 123.456, basisWeightAmount: 30 }),
      "g",
    );
    expect(result).toMatchObject({
      read: { kcal: 123.456 },
      values: { kcal: 411.52 },
    });
  });
});

describe("B3-70 2번·design 60.5: 읽지 못하면 숫자를 만들지 않는다", () => {
  it("표가 아님·흐림·잘림(isNutritionLabel false) → unreadable", () => {
    expect(
      photoNutritionResultOf(output({ isNutritionLabel: false }), "g"),
    ).toEqual({ ok: false, reason: "unreadable" });
  });

  it("네 값이 모두 null → unreadable", () => {
    expect(
      photoNutritionResultOf(
        output({ kcal: null, carbG: null, proteinG: null, fatG: null }),
        "g",
      ),
    ).toEqual({ ok: false, reason: "unreadable" });
  });

  it("일부만 읽음 → partial, 읽은 것만 오고 채울 값 없음", () => {
    expect(
      photoNutritionResultOf(output({ carbG: null, fatG: null }), "g"),
    ).toEqual({
      ok: true,
      result: "partial",
      read: { kcal: 120, proteinG: 24, carbG: null, fatG: null },
    });
  });

  it("기준을 못 읽음(글 없음, 양 없음) → unreadable", () => {
    expect(photoNutritionResultOf(output({ basisText: null }), "g")).toEqual({
      ok: false,
      reason: "unreadable",
    });
    expect(
      photoNutritionResultOf(
        output({
          basisText: "1회 제공량",
          basisWeightAmount: null,
          basisWeightUnit: null,
        }),
        "g",
      ),
    ).toEqual({ ok: false, reason: "unreadable" });
    expect(
      photoNutritionResultOf(output({ basisWeightAmount: 0 }), "g"),
    ).toEqual({ ok: false, reason: "unreadable" });
  });

  it("값이 범위 밖(음수, kcal 10,000·g 1,000 넘음) → unreadable", () => {
    expect(photoNutritionResultOf(output({ fatG: -1 }), "g")).toEqual({
      ok: false,
      reason: "unreadable",
    });
    expect(photoNutritionResultOf(output({ kcal: 10_001 }), "g")).toEqual({
      ok: false,
      reason: "unreadable",
    });
  });

  it("바꾼 값이 범위 밖(표가 1 g당이라 ×100) → unreadable", () => {
    expect(
      photoNutritionResultOf(
        output({
          kcal: 120,
          proteinG: 24,
          basisText: "1 g",
          basisWeightAmount: 1,
        }),
        "g",
      ),
    ).toEqual({ ok: false, reason: "unreadable" });
  });

  it("AI 거절·형식 오류(null) → ai_failed", () => {
    expect(photoNutritionResultOf(null, "g")).toEqual({
      ok: false,
      reason: "ai_failed",
    });
  });
});
