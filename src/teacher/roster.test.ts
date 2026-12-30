import assert from "node:assert/strict";
import { test } from "node:test";
import { parseNames } from "./names";

test("从各种粘贴格式里拆出名字", () => {
  assert.deepEqual(parseNames("张三\n李四\r\n王五"), ["张三", "李四", "王五"]);
  assert.deepEqual(parseNames("1. 张三\n2、李四\n03 王五"), ["张三", "李四", "王五"]);
  assert.deepEqual(parseNames("张三，李四、王五 赵六\t钱七"), ["张三", "李四", "王五", "赵六", "钱七"]);
});

import { mergeGroups, parseRoster } from "./names";

test("名单里认出第几组，组名不进名单", () => {
  const r = parseRoster("第一组：张三、李四\n第二组：王五\n");
  assert.deepEqual(r.names, ["张三", "李四", "王五"]);
  assert.deepEqual(r.groups, [["第一组", ["张三", "李四"]], ["第二组", ["王五"]]]);
});

test("Excel 两列（组别在前或在后）、Markdown 表格、表头和符号", () => {
  const a = parseRoster("组别\t姓名\n第1组\t张三\n第1组\t李四\n第2组\t王五");
  assert.deepEqual(a.names, ["张三", "李四", "王五"]);
  assert.deepEqual(a.groups, [["第一组", ["张三", "李四"]], ["第二组", ["王五"]]]);
  const b = parseRoster("张三\t三组\n李四\t3组\n王五\t十二组");
  assert.deepEqual(b.groups, [["第三组", ["张三", "李四"]], ["第十二组", ["王五"]]]);
  const c = parseRoster("| 组别 | 姓名 |\n|---|---|\n| 第一组 | 袁嘉豪 |\n| 第二组 | 刘奕辰 |");
  assert.deepEqual(c.names, ["袁嘉豪", "刘奕辰"]);
  assert.deepEqual(c.groups, [["第一组", ["袁嘉豪"]], ["第二组", ["刘奕辰"]]]);
});

test("组名单独一行，下面一行一个；备注、人数、序号、符号去掉", () => {
  const r = parseRoster("7.5班名单\n★第一组（8人）\n1. 张三(组长)\n2、李四 ✓\n\n第二组 共2人\n王五*\n【副组长】赵六\n迪丽·热巴");
  assert.deepEqual(r.names, ["张三", "李四", "王五", "赵六", "迪丽·热巴"]);
  assert.deepEqual(r.groups.map(([g]) => g), ["第一组", "第二组"]);
  assert.deepEqual(r.groups[1][1], ["王五", "赵六", "迪丽·热巴"]);
});

test("没写组的名单照旧，只有名字", () => {
  const r = parseRoster("张三\n李四");
  assert.deepEqual(r.names, ["张三", "李四"]);
  assert.deepEqual(r.groups, []);
});

test("并进原来的小组：换组的人挪过去，没贴的人留着", () => {
  const old: [string, string[]][] = [["第一组", ["张三", "李四"]], ["第二组", ["王五"]]];
  assert.deepEqual(mergeGroups(old, [["第二组", ["李四"]], ["第三组", ["赵六"]]]), [
    ["第一组", ["张三"]],
    ["第二组", ["王五", "李四"]],
    ["第三组", ["赵六"]],
  ]);
});
