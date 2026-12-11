// 폰 시계를 바꾼 것처럼 테스트를 돌린다 (tickets-v3 F3-57 2번). JIPBAP_TEST_CLOCK이 없으면 아무것도 하지 않는다.
//
//   JIPBAP_TEST_CLOCK=2026-12-31T23:59:00+09:00 ./node_modules/.bin/jest
//
// 인자 없는 `new Date()`와 `Date.now()`만 그 시각에서 시작해 실제 시간만큼 흐른다(멈추지 않는다). 값을 준 `new Date(x)`·`Date.parse`·
// `Date.UTC`는 그대로다. 테스트가 jest.useFakeTimers({ now })로 시계를 고정하면 그동안은 그 고정 시계가 이긴다.
// 세 시각을 한 번에 도는 것은 mobile/scripts/clock-check.sh.
const target = process.env.JIPBAP_TEST_CLOCK;

if (target) {
  const RealDate = Date;
  const targetMs = RealDate.parse(target);
  if (Number.isNaN(targetMs)) {
    throw new Error(`JIPBAP_TEST_CLOCK을 시각으로 읽지 못했다: ${target}`);
  }
  const offset = targetMs - RealDate.now();

  class ShiftedDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) {
        super(RealDate.now() + offset);
      } else {
        super(...(args as [string | number | Date]));
      }
    }

    static now(): number {
      return RealDate.now() + offset;
    }
  }

  globalThis.Date = ShiftedDate as DateConstructor;
}
