/**
 * @file AddressNormalizer.ts
 * @description 地址标准化工具，用于标准化中文地址以方便匹配
 * @author xq
 * @date 2025-01-16 13:05:00
 */
export class AddressNormalizer {

    /**
     * 标准化地址字符串。
     * 移除常见噪声并尝试标准化格式。
     */
    static normalize(address: string): string {
        if (!address) return '';

        let normalized = address.trim();

        // 1. 移除常见噪声
        normalized = normalized.replace(/[（(].*?[)）]/g, ''); // 移除括号内的内容
        normalized = normalized.replace(/\s+/g, ''); // 移除空格

        // 2. 标准化常见缩写（简化版）
        // 在实际系统中，这将使用区域数据库。

        return normalized;
    }

    /**
     * 提取区域信息（省、市、区）
     * 返回用于比较的简化字符串，例如 "北京市朝阳区"
     */
    static getRegion(address: string): string {
        if (!address) return '';
        // 用于捕获 省/市/区 的正则表达式
        // 匹配：XX省XX市XX区/县
        const regex = /(.+?(省|自治区|市))?(.+?(市|自治州|地区|盟))?(.+?(区|县|市|旗))?/;
        const match = address.match(regex);

        if (match) {
            return (match[0] || '').trim();
        }
        return address.substring(0, 6); // Fallback
    }

    /**
     * 检查两个地址是否可能是同一位置
     */
    static isSameLocation(addr1: string, addr2: string): boolean {
        const n1 = this.normalize(addr1);
        const n2 = this.normalize(addr2);

        if (!n1 || !n2) return false;
        if (n1 === n2) return true;
        if (n1.includes(n2) || n2.includes(n1)) return true;

        return false;
    }
}
