// exceljs 的浏览器打包版没有单独的类型，借用主包的
declare module "exceljs/dist/exceljs.min.js" {
  const ExcelJS: typeof import("exceljs");
  export default ExcelJS;
}
