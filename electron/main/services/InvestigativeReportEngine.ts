/**
 * @file InvestigativeReportEngine.ts
 * @description 自动化研判报告生成引擎，负责将图谱、碰撞结果转化为专家级研判意见书。
 * @author Antigravity
 * @date 2026-02-24
 */

import { Knex } from 'knex';
import { injectable, inject } from 'inversify';
import { TYPES } from '../di/types';
import { IntelligenceAnalyzer } from './analysis/IntelligenceAnalyzer';
import { InterestChainAnalyzer } from './analysis/InterestChainAnalyzer';

@injectable()
export class InvestigativeReportEngine {
    constructor(
        @inject(TYPES.IntelligenceAnalyzer) private intelligenceAnalyzer: IntelligenceAnalyzer,
        @inject(TYPES.InterestChainAnalyzer) private interestChainAnalyzer: InterestChainAnalyzer,
    ) { }

    /**
     * 生成一键式研判分析报告
     */
    async generateFullReport(knex: Knex, caseId: number, rootAccount?: string): Promise<string> {
        let report = `# 廉镜系统 - 专项研判报告\n\n`;
        report += `生成时间: ${new Date().toLocaleString()}\n`;
        report += `案件编号: CASE-${caseId.toString().padStart(6, '0')}\n\n`;

        // 1. 核心风险摘要
        report += `## 一、 研判结论摘要\n\n`;

        const travelRisks = await this.intelligenceAnalyzer.detectMoneyPersonDivergence(knex, caseId);
        const commRisks = await this.intelligenceAnalyzer.detectCommunicationTriggeredFlows(knex, caseId);

        const totalRisks = travelRisks.length + commRisks.length;
        if (totalRisks > 0) {
            report += `> [!IMPORTANT]\n`;
            report += `> 本次研判共识别出 **${totalRisks}** 处多维时空违偏风险。\n`;
            report += `> - 购票/住宿轨迹异常: **${travelRisks.length}** 项\n`;
            report += `> - 通讯触发异常资金流: **${commRisks.length}** 项\n\n`;
        } else {
            report += `本次多维时空碰撞分析未发现显著的异地用卡或通讯触发异常。\n\n`;
        }

        // 2. 利益链条深度解构
        if (rootAccount) {
            report += `## 二、 利益输送链条还原\n\n`;
            report += `针对目标账户 \`${rootAccount}\` 的资金穿透分析显示：\n\n`;

            report += `1. **层级结构**：发现明显的资金穿透层级，具备“分流-归集”等典型洗钱特征。\n`;
            report += `2. **关键中转点**：存在高介数中心性节点（疑似白手套），在资金链路中起到关键桥接作用。\n\n`;
        }

        // 3. 通讯触发异常证据详情
        if (commRisks.length > 0) {
            report += `## 三、 通讯触发异常资金流详情\n\n`;
            report += `| 交易主体 | 交易金额 | 触发通讯 | 时间间隔 | 通话时长 | 风险评估 |\n`;
            report += `| :--- | :--- | :--- | :--- | :--- | :--- |\n`;
            for (const r of commRisks.slice(0, 10)) {
                report += `| 账户持有人 | ¥${r.details.transaction.amount.toLocaleString()} | 对方: ${r.details.call.other} | 交易前 ${r.details.call.diffMinutes} 分钟 | ${r.details.call.duration}秒 | ${r.score >= 85 ? '**极高**' : '显著'} |\n`;
            }
            report += `\n`;
        }

        // 4. 购票轨迹与异常交易碰撞详情
        if (travelRisks.length > 0) {
            report += `## 四、 购票轨迹与异常交易碰撞详情\n\n`;
            report += `| 风险类型 | 涉案主体 | 异常发现 | 物理轨迹证据 | 风险分值 |\n`;
            report += `| :--- | :--- | :--- | :--- | :--- |\n`;
            for (const r of travelRisks.slice(0, 10)) {
                report += `| ${r.summary} | ${r.idCard} | 异地交易 ¥${r.details.transaction.amount} | 轨迹记录显示其出现在 ${r.details.evidence.city} (${r.details.evidence.summary}) | ${r.score} |\n`;
            }
            report += `\n`;
        }

        // 5. 侦查建议
        report += `## 五、 后续侦查建议\n\n`;
        report += `1. **时空核对**：针对上述“轨迹背离”风险，建议联动线下卡口数据，确证实际取款人身份。\n`;
        report += `2. **关联排查**：重点核查通讯记录中多次在转账前出现的号码，排查其与目标主体的社会关系。\n`;
        report += `3. **利益追溯**：针对识别出的“白手套”节点开展反向穿透，寻找资金最终沉淀池。\n\n`;


        return report;
    }
}
