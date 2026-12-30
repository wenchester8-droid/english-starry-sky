import { CLOUD_ENV } from "../lib/cloud";
/* 老师端首页的使用导览（用的是开源库 driver.js）：新老师第一次进首页自动走一遍，
   把四个入口一个个框出来讲；之后在设置中心点「再看一遍使用导览」还能再看。
   driver.js 按需加载，不进首屏。 */
const seenKey = (code: string) => `qishang:tourSeen:${code}`;

export function tourSeen(code: string) {
  if (!CLOUD_ENV) return true;
  try {
    return !!localStorage.getItem(seenKey(code));
  } catch {
    return true; // 存不了就别每次都弹
  }
}

export async function startTour(code: string) {
  const [{ driver }] = await Promise.all([
    import("driver.js"),
    import("driver.js/dist/driver.css"),
  ]);
  const has = (sel: string) => !!document.querySelector(sel);
  const steps = [
    {
      element: '.home-entry[href="#/t/exam"]',
      popover: {
        title: "第一步：新建考试",
        description:
          "填考试名称、日期、哪几个班考，再上传试卷和标准答案（可以直接把文件拖进来）。AI 整理出题目表，你核对一遍、确认。",
      },
    },
    {
      element: '.home-entry[href="#/t/grade"]',
      popover: {
        title: "第二步：AI阅卷",
        description:
          "上传全班答卷的扫描 PDF，在答卷上画一条线，把客观题和主观题分开。AI 批完后你复核一遍，点「入档」。",
      },
    },
    {
      element: '.home-entry[href="#/t/report"]',
      popover: {
        title: "第三步：学情",
        description:
          "入档后这里自动出报告：均分、分数段、薄弱知识点，还有「一错再错」「有提升」的学生。",
      },
    },
    {
      element: "button.home-entry",
      popover: {
        title: "设置中心",
        description:
          "第一次用先在这里建班级、上传学生名单。评分标准、改密码、意见反馈也在这里。",
      },
    },
    ...(has(".exam-list")
      ? [
          {
            element: ".exam-list",
            popover: {
              title: "最近的考试",
              description:
                "每次考试下面的五个圆点告诉你做到哪一步了，点卡片就能接着做。已经入档的可以「隐藏」。",
            },
          },
        ]
      : []),
  ];
  const d = driver({
    showProgress: true,
    progressText: "{{current}} / {{total}}",
    nextBtnText: "下一步",
    prevBtnText: "上一步",
    doneBtnText: "知道了",
    popoverClass: "teacher-tour",
    stagePadding: 6,
    stageRadius: 22,
    steps,
    onDestroyed: () => {
      try {
        if (CLOUD_ENV) localStorage.setItem(seenKey(code), "1");
      } catch {
        /* 隐私模式 */
      }
    },
  });
  d.drive();
}
