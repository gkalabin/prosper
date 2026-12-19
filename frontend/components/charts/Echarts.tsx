'use client';
import {splineSansMono} from '@/app/fonts';
import {
  ChartsLibrary,
  CompactBarProps,
  HorizontalBarMoneyProps,
  HorizontalBarNumbersProps,
  LabeledAmount,
  SparklineProps,
  StackedBarProps,
  TimeseriesMoneyProps,
  TimeseriesNumbersProps,
} from '@/components/charts/ChartsLibrary';
import {Echart} from '@/components/charts/Echart';
import {Amount} from '@/lib/Amount';
import {Currency, formatCurrency} from '@/lib/model/Currency';
import {formatInterval, sliceInterval} from '@/lib/util/time';
import {type EChartsOption} from 'echarts';
import {type TooltipComponentOption} from 'echarts/components';
import {CallbackDataParams} from 'echarts/types/dist/shared';

const FULL_CHART_CLASS = 'h-[300px] w-full';

function Bar(props: TimeseriesMoneyProps | TimeseriesNumbersProps) {
  return <BarOrLine {...props} type={'bar'} />;
}

function Line(props: TimeseriesMoneyProps | TimeseriesNumbersProps) {
  return <BarOrLine {...props} type={'line'} />;
}

function BarOrLine(
  props: (TimeseriesMoneyProps | TimeseriesNumbersProps) & {
    type: 'bar' | 'line';
  }
) {
  const slices = sliceInterval({
    interval: props.interval,
    granularity: props.granularity,
  });
  let values: number[] = [];
  let yAxis: EChartsOption['yAxis'] = {};
  if (isTimeseriesMoneyProps(props)) {
    values = slices.map(i => props.data.get(i.start).round().dollar());
    yAxis = {
      axisLabel: {
        formatter: currencyFormatter(props.currency),
      },
    };
  } else if (isTimeseriesNumberProps(props)) {
    values = slices.map(i => props.data.get(i.start));
    yAxis = {};
  } else {
    const exhaustiveCheck: never = props;
    throw new Error(`Unknown props type ${exhaustiveCheck}`);
  }
  return (
    <div
      data-chart-title={props.title}
      data-chart-values={JSON.stringify(values)}
    >
      <Echart
        className={FULL_CHART_CLASS}
        option={{
          grid: {
            containLabel: true,
          },
          tooltip: {},
          yAxis,
          xAxis: {
            data: slices.map(formatInterval),
          },
          title: {
            text: props.title,
          },
          series: [
            {
              type: props.type,
              name: props.title,
              data: values,
            },
          ],
        }}
      />
    </div>
  );
}

function isTimeseriesMoneyProps(
  props: TimeseriesMoneyProps | TimeseriesNumbersProps
): props is TimeseriesMoneyProps {
  return !!(props as TimeseriesMoneyProps).currency;
}

function isTimeseriesNumberProps(
  props: TimeseriesMoneyProps | TimeseriesNumbersProps
): props is TimeseriesNumbersProps {
  return !(props as TimeseriesMoneyProps).currency;
}

// Theme colours (--foreground, --muted-foreground); ECharts cannot resolve CSS variables.
const MINIMAL_CHART_COLOR = '#1b1a17';
const MINIMAL_AXIS_LABEL_COLOR = '#9a9488';
const MINIMAL_AXIS_FONT_SIZE = 12;
const MINIMAL_AXIS_MARGIN = 8;
const SPARKLINE_FILL_TOP = 'rgba(27, 26, 23, 0.14)';
const SPARKLINE_FILL_BOTTOM = 'rgba(27, 26, 23, 0)';
const SPARKLINE_SMOOTHNESS = 0.4;
const SPARKLINE_LINE_WIDTH = 2;
const SPARKLINE_ENDPOINT_SIZE = 7;
const COMPACT_BAR_COLOR = 'rgba(27, 26, 23, 0.85)';
const COMPACT_BAR_BASELINE_COLOR = 'rgba(27, 26, 23, 0.16)';
const COMPACT_BAR_CORNER_RADIUS = 6;
const COMPACT_BAR_MAX_WIDTH = 36;
const COMPACT_BAR_CATEGORY_GAP = '36%';
const COMPACT_BAR_VALUE_FONT_SIZE = 11;
const COMPACT_BAR_VALUE_DISTANCE = 6;
const COMPACT_BAR_TOP_PADDING = 24;

function Sparkline({title, currency, data}: SparklineProps) {
  const values = data.map(d => d.amount.round().dollar());
  return (
    <div data-chart-title={title} data-chart-values={JSON.stringify(values)}>
      <Echart
        className="h-32 w-full"
        option={{
          grid: {left: 0, right: 6, top: 8, bottom: 0},
          xAxis: {
            type: 'category',
            show: false,
            boundaryGap: false,
            data: data.map(d => d.label),
          },
          yAxis: {type: 'value', show: false, scale: true},
          tooltip: {
            trigger: 'axis',
            formatter: labeledAmountTooltipFormatter(currency, data),
          },
          color: [MINIMAL_CHART_COLOR],
          series: [
            {
              type: 'line',
              name: title,
              data: values,
              showSymbol: false,
              smooth: SPARKLINE_SMOOTHNESS,
              smoothMonotone: 'x',
              lineStyle: {width: SPARKLINE_LINE_WIDTH},
              areaStyle: {
                color: {
                  type: 'linear',
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    {offset: 0, color: SPARKLINE_FILL_TOP},
                    {offset: 1, color: SPARKLINE_FILL_BOTTOM},
                  ],
                },
              },
              markPoint: {
                symbol: 'circle',
                symbolSize: SPARKLINE_ENDPOINT_SIZE,
                data: [
                  {name: title, coord: [values.length - 1, values.at(-1) ?? 0]},
                ],
                label: {show: false},
              },
            },
          ],
        }}
      />
    </div>
  );
}

function CompactBar({title, currency, data}: CompactBarProps) {
  const values = data.map(d => d.amount.round().dollar());
  return (
    <div data-chart-title={title} data-chart-values={JSON.stringify(values)}>
      <Echart
        className="h-40 w-full"
        option={{
          grid: {
            left: 4,
            right: 4,
            top: COMPACT_BAR_TOP_PADDING,
            bottom: 0,
            outerBoundsMode: 'same',
            outerBoundsContain: 'axisLabel',
          },
          xAxis: {
            type: 'category',
            data: data.map(d => d.label),
            axisLine: {
              show: true,
              lineStyle: {color: COMPACT_BAR_BASELINE_COLOR, width: 1},
            },
            axisTick: {show: false},
            axisLabel: {
              hideOverlap: true,
              color: MINIMAL_AXIS_LABEL_COLOR,
              fontFamily: splineSansMono.style.fontFamily,
              fontSize: MINIMAL_AXIS_FONT_SIZE,
              margin: MINIMAL_AXIS_MARGIN,
            },
          },
          yAxis: {
            type: 'value',
            show: false,
            min: value => Math.min(0, value.min),
          },
          tooltip: {
            trigger: 'axis',
            axisPointer: {type: 'none'},
            formatter: labeledAmountTooltipFormatter(currency, data),
          },
          series: [
            {
              type: 'bar',
              name: title,
              data: values,
              barMaxWidth: COMPACT_BAR_MAX_WIDTH,
              barCategoryGap: COMPACT_BAR_CATEGORY_GAP,
              itemStyle: {
                color: COMPACT_BAR_COLOR,
                borderRadius: [
                  COMPACT_BAR_CORNER_RADIUS,
                  COMPACT_BAR_CORNER_RADIUS,
                  0,
                  0,
                ],
              },
              emphasis: {
                itemStyle: {color: MINIMAL_CHART_COLOR},
              },
              label: {
                show: true,
                position: 'top',
                distance: COMPACT_BAR_VALUE_DISTANCE,
                formatter: params => {
                  const point = data[params.dataIndex];
                  return point
                    ? formatCompactCurrency(currency, point.amount.round())
                    : '';
                },
                color: MINIMAL_CHART_COLOR,
                fontFamily: splineSansMono.style.fontFamily,
                fontSize: COMPACT_BAR_VALUE_FONT_SIZE,
                fontWeight: 500,
              },
              labelLayout: {hideOverlap: true},
            },
          ],
        }}
      />
    </div>
  );
}

function labeledAmountTooltipFormatter(
  c: Currency,
  data: Array<LabeledAmount>
): TooltipFormatterCallback {
  return (params: ToolTipFormatterParams) => {
    const first = Array.isArray(params) ? params[0] : params;
    if (!first) {
      return '';
    }
    const formatted = mustFormatCurrency(c, first.value);
    const point = data[first.dataIndex];
    return point ? `${point.label} · ${formatted}` : formatted;
  };
}

// Formats an amount compactly for tight bar labels (e.g. £25.3k, £7.5k, £998).
function formatCompactCurrency(currency: Currency, amount: Amount): string {
  return formatCurrency(currency, amount, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
}

function isHorizontalBarMoneyProps(
  props: HorizontalBarMoneyProps | HorizontalBarNumbersProps
): props is HorizontalBarMoneyProps {
  return !!(props as HorizontalBarMoneyProps).currency;
}

function isHorizontalBarNumberProps(
  props: HorizontalBarMoneyProps | HorizontalBarNumbersProps
): props is HorizontalBarNumbersProps {
  return !(props as HorizontalBarMoneyProps).currency;
}

function HorizontalBar(
  props: HorizontalBarMoneyProps | HorizontalBarNumbersProps
) {
  const categories = props.data.map(({name}) => name);
  let values: number[] = [];
  let xAxis: EChartsOption['xAxis'] = {};
  if (isHorizontalBarMoneyProps(props)) {
    values = props.data.map(({amount}) => amount.round().dollar());
    xAxis = {
      type: 'value',
      axisLabel: {
        formatter: currencyFormatter(props.currency),
      },
    };
  } else if (isHorizontalBarNumberProps(props)) {
    values = props.data.map(({amount}) => amount);
    xAxis = {
      type: 'value',
    };
  } else {
    const exhaustiveCheck: never = props;
    throw new Error(`Unknown props type ${exhaustiveCheck}`);
  }
  return (
    <Echart
      className={FULL_CHART_CLASS}
      option={{
        title: {
          text: props.title,
        },
        grid: {
          containLabel: true,
        },
        tooltip: {},
        xAxis,
        yAxis: {
          type: 'category',
          data: categories,
        },
        series: [
          {
            type: 'bar',
            name: props.title,
            data: values,
          },
        ],
      }}
    />
  );
}

function stackedBarChartTooltip(c: Currency): EChartsOption {
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'shadow',
      },
      formatter: stackedBarChartTooltipFormatter(c),
    },
  };
}

type TooltipFormatterCallback = Exclude<
  NonNullable<TooltipComponentOption['formatter']>,
  string
>;
type SingleTooltipFormatterParams = CallbackDataParams & {
  axisValueLabel?: string;
};

type ToolTipFormatterParams =
  SingleTooltipFormatterParams | Array<SingleTooltipFormatterParams>;

function stackedBarChartTooltipFormatter(
  c: Currency
): TooltipFormatterCallback {
  return (params: ToolTipFormatterParams) => {
    if (!Array.isArray(params)) {
      throw new Error(`Stacked bar should have params array, got ${params}`);
    }
    if (params.length === 0) {
      return 'No data';
    }
    const rows = params
      .sort((a, b) => mustBeNumber(b.value) - mustBeNumber(a.value))
      .filter(p => p.value != 0)
      .map(p => {
        return `
        <div class="flex gap-2">
          <div class="grow">
            ${p.marker} ${p.seriesName}
          </div>
          <div class="font-medium">
            ${mustFormatCurrency(c, p.value)}
          </div>
        </div>
        `;
      })
      .join('\n');
    const out = `
      <div>
        <span class="text-lg">
          ${params[0].axisValueLabel}
        </span>
        ${rows}
      </div>`;
    return out;
  };
}

function mustBeNumber(v: unknown): number {
  if (typeof v === 'number') {
    return v;
  }
  throw new Error(`Unexpected value ${v}`);
}

function currencyFormatter(c: Currency) {
  return (v: number) => formatCurrency(c, Amount.fromDollar(v).round());
}

function mustFormatCurrency(c: Currency, v: unknown): string {
  if (typeof v === 'number') {
    return currencyFormatter(c)(v);
  }
  throw new Error(`Unexpected value ${v}`);
}

function StackedBar({
  data,
  granularity,
  interval,
  currency,
  title,
}: StackedBarProps) {
  const slices = sliceInterval({interval, granularity});
  return (
    <Echart
      className={FULL_CHART_CLASS}
      option={{
        ...stackedBarChartTooltip(currency),
        grid: {
          containLabel: true,
        },
        yAxis: {
          axisLabel: {
            formatter: currencyFormatter(currency),
          },
        },
        xAxis: {
          data: slices.map(formatInterval),
        },
        title: {
          text: title,
        },
        series: data.map(({name, series}) => ({
          type: 'bar',
          stack: 'money',
          name,
          data: slices.map(i => series.get(i.start).round().dollar()),
        })),
      }}
    />
  );
}

export const Echarts: ChartsLibrary = {
  Line,
  Bar,
  Sparkline,
  CompactBar,
  HorizontalBar,
  StackedBar,
};
