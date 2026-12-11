/**
 * 글자 대조에서 WORD JOINER(U+2060)를 뺀다 (jest.config.js setupFilesAfterEnv).
 *
 * 알림 줄은 보이는 글자에서 숫자 바로 뒤 한글 앞에 U+2060을 넣어 그린다 (design-v3 58.12 3차 fe 1번, NoticeLine).
 * 명세는 jest가 대조하는 글자를 원래 문자열 그대로 두라고 한다. 그래서 RNTL이 글자를 견줄 때만 그 문자를 지운다.
 * RNTL의 질의·매처는 부를 때마다 matches 모듈의 matches를 꺼내 쓰므로(CommonJS), 그 자리를 감싼다.
 * 넣는 일 자체는 notice-line.test.tsx가 그려진 글자의 원문으로 따로 대조한다.
 */
import * as rntlMatches from "@testing-library/react-native/dist/matches";

const WORD_JOINER = /\u2060/g;
const original = rntlMatches.matches;

(rntlMatches as { matches: typeof original }).matches = (
  matcher,
  text,
  ...rest
) =>
  original(
    matcher,
    typeof text === "string" ? text.replace(WORD_JOINER, "") : text,
    ...rest,
  );
