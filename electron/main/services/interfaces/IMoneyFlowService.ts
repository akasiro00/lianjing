/**
 * @file IMoneyFlowService.ts
 * @description 资金流向服务接口定义
 */

export interface IMoneyFlowLink {
    source: string;
    target: string;
    value: number;
    count: number;
    depth?: number;
}

export interface IMoneyFlowNode {
    id: string; // 账号或姓名
    name: string;
    type: 'account' | 'person' | 'company';
    label?: string; // 用于显示的标签
    depth?: number;
    bcScore?: number; // 介数中心性评分
    isSuspicious?: boolean; // 是否疑似异常
    riskLevel?: 'low' | 'medium' | 'high'; // 风险等级
}

export interface IMoneyFlowResult {
    nodes: IMoneyFlowNode[];
    links: IMoneyFlowLink[];
    /** 图谱扩展达到节点上限、只返回了部分结果 */
    truncated?: boolean;
    truncatedAtNodes?: number;
}

export interface IMoneyFlowService {
    /**
     * 从特定目标 (账户或姓名) 开始分析资金流向
     */
    analyzeFlow(
        caseId: number,
        rootTarget: string,
        direction?: 'in' | 'out' | 'both',
        maxDepth?: number,
        filters?: {
            amount?: { op: string, value: number },
            opponent?: { mode: 'include' | 'exclude', keywords: string[] }
        }
    ): Promise<IMoneyFlowResult>;

    /**
     * 检测循环资金回路
     */
    detectCycles(
        caseId: number,
        target?: string,
        threshold?: number,
        maxDepth?: number
    ): Promise<string[][]>;

    /** 同 detectCycles，另外返回是否因上限截断 */
    detectCyclesWithStatus(
        caseId: number,
        target?: string,
        threshold?: number,
        maxDepth?: number
    ): Promise<{ cycles: string[][]; truncated: boolean }>;

    /**
     * 获取两个节点之间的详细交易
     */
    getFlowDetails(
        caseId: number,
        source: string,
        target: string,
        filters?: {
            amount?: { op: string, value: number },
            opponent?: { mode: 'include' | 'exclude', keywords: string[] }
        }
    ): Promise<any[]>;

    /**
     * 获取指定节点的资金时间轴数据
     */
    getNodeTimeline(
        caseId: number,
        account: string
    ): Promise<Array<{ date: string, amountIn: number, amountOut: number, countIn: number, countOut: number }>>;

    /**
     * [高级] 利益输送链条深度分析
     */
    analyzeInterestChain(
        caseId: number,
        rootTarget: string,
        direction?: 'in' | 'out' | 'both',
        maxDepth?: number
    ): Promise<any>;

    /**
     * 资金来源追踪 (向上)
     */
    traceSource(
        caseId: number,
        transaction: any,
        options?: { timeWindowHours?: number }
    ): Promise<any[]>;

    /**
     * 资金去向追踪 (向下)
     */
    traceTarget(
        caseId: number,
        transaction: any,
        options?: { timeWindowHours?: number }
    ): Promise<any[]>;

    /**
     * 获取指定交易及其上下文流水 (反溯)
     */
    getTransactionsWithContext(
        caseId: number,
        transaction: any,
        options?: { radius?: number }
    ): Promise<any[]>;
}
