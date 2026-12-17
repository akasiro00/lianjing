/**
 * @file AlgorithmUtils.ts
 * @description 分析插件的通用算法工具类
 * @author xq
 * @date 2025-01-16 13:30:00
 */
import dayjs from 'dayjs';
import { Knex } from 'knex';

export default class AlgorithmUtils {

    /**
     * 格式化日期为 YYYY-MM-DD HH:mm:ss
     */
    static formatDate(date: string | Date): string {
        return dayjs(date).format('YYYY-MM-DD HH:mm:ss');
    }

    /**
     * 获取一天的开始和结束时间
     */
    static getDayRange(date: string | Date): { start: string, end: string } {
        const d = dayjs(date);
        return {
            start: d.startOf('day').format('YYYY-MM-DD HH:mm:ss'),
            end: d.endOf('day').format('YYYY-MM-DD HH:mm:ss')
        };
    }

    /**
     * 执行“同行”分析的辅助方法
     * 匹配同一航班/火车/酒店的记录
     */
    static async findCompanions(knex: Knex, table: string, keyField: string, dateField: string, personField: string, idField: string): Promise<any[]> {
        // 这是一个复杂的查询，通常实现为自连接或聚合
        // 对于 SQLite，我们可以使用 group by

        // 1. 查找所有人数 > 1 的行程
        /*
          SELECT flight_number, flight_date, COUNT(DISTINCT id_number) as cnt 
          FROM flight_records 
          GROUP BY flight_number, flight_date 
          HAVING cnt > 1
        */

        // 这只是工具类的占位符结构。
        // 具体的实施将在实现具体插件时完成。
        return [];
    }
}
