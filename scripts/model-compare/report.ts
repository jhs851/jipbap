/**
 * compare.ts의 결과 JSON을 api-v2 13.8의 표로 바꾼다 (모델별 정답률, 흔들림, 문장당 비용·시간, 문장별 결과).
 *
 *   node scripts/model-compare/report.ts <결과 JSON>
 */
import { readFileSync } from "node:fs";

type Result = {
  model: string;
  run: number;
  id: string;
  pass: boolean;
  got: string;
  cost: number;
  ms: number;
  calls: number;
};
type Call = {
  model: string;
  route: string;
  ms: number;
  error: string | null;
  stop: string | null;
};

const file = process.argv[2];
if (file === undefined) throw new Error("쓰는 법: report.ts <결과 JSON>");
const data = JSON.parse(readFileSync(file, "utf8")) as {
  spent: number;
  stopped: boolean;
  results: Result[];
  calls: Call[];
};

const models = [...new Set(data.results.map((r) => r.model))];
const ids = [...new Set(data.results.map((r) => r.id))];

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

console.log(
  "| 모델 | 정답 | 흔들림(2번 결과가 다른 문장) | 문장당 비용(평균) | 문장당 시간(중앙값) | API 오류·거절 |",
);
console.log("|---|---|---|---|---|---|");
for (const model of models) {
  const rows = data.results.filter((r) => r.model === model);
  const passed = rows.filter((r) => r.pass).length;
  const flaky = ids.filter((id) => {
    const pair = rows.filter((r) => r.id === id);
    return (
      pair.length === 2 &&
      (pair[0].pass !== pair[1].pass || pair[0].got !== pair[1].got)
    );
  });
  const flakyPass = ids.filter((id) => {
    const pair = rows.filter((r) => r.id === id);
    return pair.length === 2 && pair[0].pass !== pair[1].pass;
  });
  const cost = rows.reduce((sum, r) => sum + r.cost, 0) / rows.length;
  const errors = data.calls.filter(
    (c) => c.model === model && (c.error !== null || c.stop === "refusal"),
  ).length;
  console.log(
    `| ${model} | ${passed}/${rows.length} | 판정이 갈림 ${flakyPass.length}개 (${flakyPass.join(", ") || "-"}), 글자까지 다름 ${flaky.length}개 | $${cost.toFixed(4)} | ${(median(rows.map((r) => r.ms)) / 1000).toFixed(1)}초 | ${errors} |`,
  );
}

console.log("\n| # | " + models.map((m) => `${m} 1 / 2`).join(" | ") + " |");
console.log("|---|" + models.map(() => "---").join("|") + "|");
for (const id of ids) {
  const cells = models.map((model) => {
    const pair = data.results
      .filter((r) => r.model === model && r.id === id)
      .sort((a, b) => a.run - b.run);
    return pair.map((r) => (r.pass ? "○" : "✕")).join(" / ") || "-";
  });
  console.log(`| ${id} | ${cells.join(" | ")} |`);
}

console.log("\n틀린 결과:");
for (const r of data.results.filter((r) => !r.pass)) {
  console.log(`- ${r.model} ${r.run}회 #${r.id}: ${r.got.slice(0, 240)}`);
}
console.log(
  `\n누계 $${data.spent.toFixed(4)}${data.stopped ? " (예산에서 멈춤)" : ""}`,
);
