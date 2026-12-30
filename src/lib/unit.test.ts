import assert from "node:assert/strict";
import { test } from "node:test";
import { routeCols } from "./unit";

test("学习路线列数：不增加行数的前提下尽量均分", () => {
  assert.equal(routeCols(1000, 8), 4, "电脑宽屏 8 单元排 4+4");
  assert.equal(routeCols(1000, 10), 5, "电脑宽屏 10 单元排 5+5");
  assert.equal(routeCols(1000, 6), 6, "电脑宽屏 6 单元排一行");
  assert.equal(routeCols(650, 8), 4, "中等宽度 8 单元排 4+4");
  assert.equal(routeCols(650, 10), 5, "中等宽度 10 单元排 5+5");
  assert.equal(routeCols(360, 8), 3, "手机窄屏保持 3 列");
  assert.equal(routeCols(360, 10), 3, "手机窄屏 10 单元保持 3 列");
});
