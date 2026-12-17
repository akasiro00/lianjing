/**
 * @file echartsTheme.ts
 * @description Pro 分析 ECharts 主题，现代风格，兼容深色/浅色模式
 * @author xq
 * @date 2025-01-16 13:30:00
 */

const colorPalette = [
    '#1664FF', // 主蓝色
    '#00B578', // 成功绿
    '#FF7D00', // 警告橙
    '#F53F3F', // 危险红
    '#722ED1', // 紫色
    '#F7BA1E', // 黄色
    '#00B42A', // 绿色
    '#165DFF', // 蓝色
];

export const proTheme = {
    color: colorPalette,
    backgroundColor: 'transparent',
    tooltip: {
        backgroundColor: 'rgba(255, 255, 255, 0.9)',
        borderColor: '#E5E6EB',
        textStyle: {
            color: '#1D2129'
        },
        padding: [10, 14],
        extraCssText: 'box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08); border-radius: 4px;'
    },
    title: {
        textStyle: {
            color: '#1D2129',
            fontWeight: 600
        },
        subtextStyle: {
            color: '#86909C'
        }
    },
    legend: {
        textStyle: {
            color: '#4E5969'
        },
        inactiveColor: '#C9CDD4'
    },
    grid: {
        borderColor: '#E5E6EB'
    },
    categoryAxis: {
        axisLine: {
            show: true,
            lineStyle: {
                color: '#E5E6EB'
            }
        },
        axisTick: {
            show: false
        },
        axisLabel: {
            color: '#86909C'
        },
        splitLine: {
            show: false
        }
    },
    valueAxis: {
        axisLine: {
            show: false
        },
        axisTick: {
            show: false
        },
        axisLabel: {
            color: '#86909C'
        },
        splitLine: {
            show: true,
            lineStyle: {
                color: '#E5E6EB',
                type: 'dashed'
            }
        }
    },
    line: {
        smooth: true,
        symbol: 'circle',
        symbolSize: 8,
        lineStyle: {
            width: 3
        }
    },
    graph: {
        color: colorPalette,
        itemStyle: {
            borderColor: '#fff',
            borderWidth: 1
        },
        lineStyle: {
            color: '#C9CDD4',
            curveness: 0.3
        }
    }
};

// 深色模式覆盖 (如果需要动态应用，或者作为单独的主题)
export const proThemeDark = {
    ...proTheme,
    tooltip: {
        backgroundColor: 'rgba(35, 35, 36, 0.9)',
        borderColor: '#363637',
        textStyle: {
            color: '#F2F3F5'
        },
        extraCssText: 'box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4); border-radius: 4px;'
    },
    title: {
        textStyle: {
            color: '#F2F3F5'
        },
        subtextStyle: {
            color: '#86909C'
        }
    },
    legend: {
        textStyle: {
            color: '#C9CDD4'
        },
        inactiveColor: '#4E5969'
    },
    categoryAxis: {
        ...proTheme.categoryAxis,
        axisLine: {
            lineStyle: {
                color: '#363637'
            }
        },
        axisLabel: {
            color: '#86909C'
        }
    },
    valueAxis: {
        ...proTheme.valueAxis,
        splitLine: {
            lineStyle: {
                color: '#363637',
                type: 'dashed'
            }
        },
        axisLabel: {
            color: '#86909C'
        }
    },
    graph: {
        ...proTheme.graph,
        itemStyle: {
            borderColor: '#232324',
            borderWidth: 1
        },
        lineStyle: {
            color: '#4E5969',
            curveness: 0.3
        }
    }
};
