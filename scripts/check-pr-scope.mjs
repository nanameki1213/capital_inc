// テストの変更は、テストだけの PR で出す（2026-11-28、オーナー指示）。
// PR の変更ファイルを base と比べ、テストとそれ以外が混ざっていたら失敗する。
// 使い方：node scripts/check-pr-scope.mjs <base の ref>（例：origin/main）
import { execFileSync } from "node:child_process";
import console from "node:console";
import process from "node:process";

const base = process.argv[2];
if (base === undefined) {
  console.error("base の ref を渡してください（例：node scripts/check-pr-scope.mjs origin/main）");
  process.exit(2);
}

// テストとして数えるもの。テスト用のマスターデータ（test-support/、test-fixtures.ts）は数えない。
// 型を変えたときに、同じ PR で直す必要があるため。
const TEST_PATTERNS = [/\.test\.tsx?$/, /(^|\/)__snapshots__\//];
const isTest = (file) => TEST_PATTERNS.some((p) => p.test(file));

const files = execFileSync("git", ["diff", "--name-only", `${base}...HEAD`], { encoding: "utf8" })
  .split("\n")
  .filter((f) => f !== "");

const tests = files.filter(isTest);
const others = files.filter((f) => !isTest(f));

if (tests.length > 0 && others.length > 0) {
  console.error(
    "テストとそれ以外のファイルが、1つの PR に混ざっています。テストは別の PR に分けてください。",
  );
  console.error("\nテスト：");
  for (const f of tests) console.error(`  ${f}`);
  console.error("\nそれ以外：");
  for (const f of others) console.error(`  ${f}`);
  process.exit(1);
}

const kind = tests.length > 0 ? "テストだけ" : "テストなし";
console.log(`OK：${kind}の PR です（${String(files.length)}ファイル）。`);
