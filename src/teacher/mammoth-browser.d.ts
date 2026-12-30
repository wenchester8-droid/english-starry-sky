// mammoth 的浏览器版没有自带类型，只声明用到的这一个函数
declare module "mammoth/mammoth.browser.js" {
  export function extractRawText(input: {
    arrayBuffer: ArrayBuffer;
  }): Promise<{ value: string }>;
}
