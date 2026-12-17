// 本文件已废弃并清空：客户端汇总聚合管线（buildBankPivotSummaryRows 等）在迁移到后端
// SQL 聚合（pivot:bank-summary，见 electron/main/services/pivot/bankPivotQuery.ts）后成为死代码，
// 生产路径零引用（tests/unit/bankPivotBackendAggregation.spec.ts 断言 loader 不得引用它）。
// 文件本体待构建工具链可用时物理删除。
export {}
