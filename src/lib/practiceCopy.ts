import type { PRIMARY_SKINS } from "../store/gameState";

export type PracticeCopy = { title: string; start: string; next: string; summary: string; again: string; done: string };

const practiceCopy: Record<(typeof PRIMARY_SKINS)[number]["id"], PracticeCopy> = {
  base: { title: "单元练习", start: "开始练习", next: "下一题", summary: "查看成绩", again: "再来一轮", done: "本轮完成" },
  fantasy: {
    title: "冒险地图",
    start: "开始冒险",
    next: "前往下一站",
    summary: "查看冒险记录",
    again: "再次冒险",
    done: "冒险结束",
  },
  agent: {
    title: "任务档案",
    start: "执行任务",
    next: "下一条线索",
    summary: "查看任务报告",
    again: "再接任务",
    done: "任务结束",
  },
  delta: { title: "训练部署", start: "开始行动", next: "下一个目标", summary: "查看战报", again: "再次行动", done: "行动结束" },
  genshin: {
    title: "练习委托",
    start: "接取委托",
    next: "下一项委托",
    summary: "查看委托记录",
    again: "再接委托",
    done: "委托结束",
  },
  pixel: { title: "关卡练习", start: "开始闯关", next: "下一道挑战", summary: "查看闯关成绩", again: "再闯一轮", done: "闯关结束" },
  cafe: {
    title: "练习菜单",
    start: "开始营业",
    next: "下一单",
    summary: "查看营业小结",
    again: "再次营业",
    done: "本轮营业结束",
  },
  shanhai: {
    title: "山海研习",
    start: "开始游历",
    next: "前往下一境",
    summary: "查看游历志",
    again: "再游山海",
    done: "游历结束",
  },
  sakura: {
    title: "练习手账",
    start: "开始研习",
    next: "翻到下一页",
    summary: "查看研习小结",
    again: "再写一轮",
    done: "手账记录完成",
  },
  ocean: {
    title: "深海训练",
    start: "开始下潜",
    next: "下一处海域",
    summary: "查看潜水日志",
    again: "再次下潜",
    done: "下潜结束",
  },
  frozen: {
    title: "冰雪探险",
    start: "开始探雪",
    next: "下一处雪景",
    summary: "查看探雪记录",
    again: "再次探雪",
    done: "探雪结束",
  },
  mixue: {
    title: "甜筒小镇",
    start: "开始逛小镇",
    next: "下一家小店",
    summary: "查看小镇足迹",
    again: "再逛一轮",
    done: "小镇之旅结束",
  },
};

export function practiceCopyFor(skin = "base"): PracticeCopy {
  return practiceCopy[skin as keyof typeof practiceCopy] ?? practiceCopy.base;
}
