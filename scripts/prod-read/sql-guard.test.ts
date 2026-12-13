import { describe, expect, it } from "vitest";
import { checkReadOnlySql, maskLiteralsAndComments } from "./sql-guard.ts";

describe("checkReadOnlySql: 받는 것", () => {
  it.each([
    "select 1",
    "SELECT name, kcal FROM recipes ORDER BY kcal DESC LIMIT 10",
    "select 1;",
    "  select 1 ;  ",
    "with r as (select * from recipes) select count(*) from r",
    "(select 1) union (select 2)",
    "select name from recipes where name like '%delete%'",
    "select 'it''s; drop table x' as t",
    "select E'a\\'; delete' as t",
    "select $$; insert $$ as t, $tag$ update $tag$ as u",
    'select "set" from (select 1 as "set") s',
    "select 1 -- ; delete\n",
    "select /* drop /* nested */ table */ 1",
    "select created_at, updated_at, deleted_weight_dates from x",
    "select w.week_start, count(*) from weekly_plans w join plan_items p on p.plan_id = w.id group by 1",
  ])("%s", (sql) => {
    expect(checkReadOnlySql(sql).ok).toBe(true);
  });

  it("끝 세미콜론을 뗀 원문을 돌려준다", () => {
    expect(checkReadOnlySql(" select 1 ; ")).toEqual({
      ok: true,
      sql: "select 1",
    });
  });
});

describe("checkReadOnlySql: 거절", () => {
  it.each([
    ["", "비어"],
    ["insert into recipes values (1)", "SELECT"],
    ["update recipes set kcal = 1", "SELECT"],
    ["delete from recipes", "SELECT"],
    ["drop table recipes", "SELECT"],
    ["create table x (id int)", "SELECT"],
    [
      "alter role assistant_log_reader set default_transaction_read_only = off",
      "SELECT",
    ],
    ["set default_transaction_read_only = off", "SELECT"],
    ["begin", "SELECT"],
    ["copy recipes to stdout", "SELECT"],
    ["explain analyze delete from recipes", "SELECT"],
    ["select 1; delete from recipes", "하나만"],
    ["select 1; select 2", "하나만"],
    ["with d as (delete from recipes returning *) select * from d", "DELETE"],
    ["with u as (update recipes set kcal = 1 returning *) select 1", "UPDATE"],
    ["with i as (insert into x values (1) returning *) select 1", "INSERT"],
    ["select * into new_table from recipes", "INTO"],
    ["select * from recipes for update", "UPDATE"],
    ["select * from recipes for share", "SHARE"],
    [
      "select query_to_xml('delete from recipes', true, true, '')",
      "query_to_xml",
    ],
    [
      "select set_config('default_transaction_read_only', 'off', false)",
      "set_config",
    ],
    ["select pg_advisory_lock(1)", "pg_advisory"],
    ["select pg_sleep(100)", "pg_sleep"],
    ["select pg_read_file('/etc/passwd')", "pg_read_"],
    ["select nextval('recipes_id_seq')", "nextval"],
    ["select dblink_exec('x', 'delete')", "dblink"],
    ["select lo_import('/etc/passwd')", "lo_"],
    ["select 'unclosed", "닫히지"],
    ["select /* unclosed", "닫히지"],
    ['select "unclosed', "닫히지"],
    ["select $$unclosed", "닫히지"],
    [`select ${"1,".repeat(10_001)}1`, "깁니다"],
  ])("%s", (sql, reason) => {
    const result = checkReadOnlySql(sql);
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.reason).toContain(reason);
  });
});

describe("maskLiteralsAndComments", () => {
  it("글자·이름·주석을 공백으로 바꾼다", () => {
    expect(
      maskLiteralsAndComments(
        `select 'a;b', "c;d", $x$e;f$x$ -- g;h\nfrom t /* i;j */`,
      ),
    ).toBe("select  ,  ,    \nfrom t  ");
  });

  it("$1 같은 자리 표시와 이름 속 $는 글자 시작으로 보지 않는다", () => {
    expect(maskLiteralsAndComments("select a$b, $1")).toBe("select a$b, $1");
  });
});
