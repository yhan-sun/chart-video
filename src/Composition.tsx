import type { CSSProperties } from "react";
import { useMemo } from "react";
import {
  AbsoluteFill,
  Composition,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { APP_LOCALE, CHINESE_FONT_STACK, zhCopy } from "./localization";

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const DURATION_SECONDS = 15;
const DURATION_FRAMES = DURATION_SECONDS * FPS;
const TRACKING_TRAVEL_RATIO = 0.42;

type TimeSeriesPoint = {
  label: string;
  value: number;
  season: string;
};

type StoryBeat = {
  id: string;
  title: string;
  subtitle: string;
  start: number;
  end: number;
  color: string;
  accent: string;
};

type DataStoryProps = {
  title: string;
  subtitle: string;
  unit: string;
  data: TimeSeriesPoint[];
};

type ChartGeometry = ReturnType<typeof getChartGeometry>;

const sourceSeries: TimeSeriesPoint[] = [
  { label: "2021 / 冬季", value: 100, season: "冬季" },
  { label: "2021 / 春季", value: 108, season: "春季" },
  { label: "2021 / 夏季", value: 123, season: "夏季" },
  { label: "2021 / 秋季", value: 118, season: "秋季" },
  { label: "2022 / 冬季", value: 112, season: "冬季" },
  { label: "2022 / 春季", value: 131, season: "春季" },
  { label: "2022 / 夏季", value: 155, season: "夏季" },
  { label: "2022 / 秋季", value: 149, season: "秋季" },
  { label: "2023 / 冬季", value: 160, season: "冬季" },
  { label: "2023 / 春季", value: 184, season: "春季" },
  { label: "2023 / 夏季", value: 219, season: "夏季" },
  { label: "2023 / 秋季", value: 207, season: "秋季" },
  { label: "2024 / 冬季", value: 214, season: "冬季" },
  { label: "2024 / 春季", value: 241, season: "春季" },
  { label: "2024 / 夏季", value: 269, season: "夏季" },
  { label: "2024 / 秋季", value: 264, season: "秋季" },
];

const storyBeats: StoryBeat[] = [
  {
    id: "signal",
    title: "信号捕获",
    subtitle: "趋势先从低噪声区浮现，画面保持克制。",
    start: 0,
    end: 2,
    color: "#f4efe4",
    accent: "#9ddde5",
  },
  {
    id: "compression",
    title: "冬季压缩",
    subtitle: "波动被压紧，动能进入蓄积状态。",
    start: 2,
    end: 5,
    color: "#a9dce6",
    accent: "#77cbd8",
  },
  {
    id: "ignition",
    title: "春季点火",
    subtitle: "曲线开始加速，但镜头仍然缓慢推进。",
    start: 5,
    end: 8,
    color: "#d8ff7a",
    accent: "#eef7c2",
  },
  {
    id: "breakout",
    title: "夏季突破",
    subtitle: "增长成为主角，光线只在峰值处增强。",
    start: 8,
    end: 11,
    color: "#ff9d7a",
    accent: "#ffd4c3",
  },
  {
    id: "reversal",
    title: "秋季反转",
    subtitle: "曲线回落，但底部已经抬升。",
    start: 11,
    end: 13,
    color: "#c9b7ff",
    accent: "#f0eaff",
  },
  {
    id: "baseline",
    title: "新基线",
    subtitle: "最后不是峰值，而是一个新的系统状态。",
    start: 13,
    end: DURATION_SECONDS,
    color: "#f4efe4",
    accent: "#d8ff7a",
  },
];

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

const lerp = (from: number, to: number, progress: number) =>
  from + (to - from) * progress;

const getActiveBeatIndex = (seconds: number) => {
  const index = storyBeats.findIndex(
    (beat) => seconds >= beat.start && seconds < beat.end,
  );
  return index === -1 ? storyBeats.length - 1 : index;
};

const getLinearProgress = (frame: number) => clamp(frame / (DURATION_FRAMES - 1));

const getValueAtProgress = (data: TimeSeriesPoint[], progress: number) => {
  const exactIndex = clamp(progress) * (data.length - 1);
  const left = Math.floor(exactIndex);
  const right = Math.min(data.length - 1, left + 1);
  const local = exactIndex - left;
  return lerp(data[left].value, data[right].value, local);
};

const getChartGeometry = (data: TimeSeriesPoint[]) => {
  const min = Math.min(...data.map((point) => point.value));
  const max = Math.max(...data.map((point) => point.value));
  const pad = (max - min) * 0.16;
  const chart = {
    left: 130,
    top: 376,
    width: 1900,
    height: 360,
    min: min - pad,
    max: max + pad,
  };

  const points = data.map((point, index) => {
    const x = chart.left + (index / (data.length - 1)) * chart.width;
    const y =
      chart.top +
      ((chart.max - point.value) / (chart.max - chart.min)) * chart.height;
    return { x, y };
  });

  const path = createSmoothPath(points);

  return {
    ...chart,
    path,
    points,
  };
};

const getTrackingShift = (chart: ChartGeometry, progress: number) => {
  return -chart.width * TRACKING_TRAVEL_RATIO * clamp(progress);
};

const getHeadPoint = (chart: ChartGeometry, progress: number) => {
  const exactIndex = clamp(progress) * (chart.points.length - 1);
  const left = Math.floor(exactIndex);
  const right = Math.min(chart.points.length - 1, left + 1);
  const local = exactIndex - left;
  return {
    x: lerp(chart.points[left].x, chart.points[right].x, local),
    y: lerp(chart.points[left].y, chart.points[right].y, local),
  };
};

const createSmoothPath = (points: { x: number; y: number }[]) => {
  if (points.length < 2) {
    return "";
  }

  const segments = [`M ${points[0].x} ${points[0].y}`];

  for (let index = 0; index < points.length - 1; index++) {
    const previous = points[Math.max(0, index - 1)];
    const current = points[index];
    const next = points[index + 1];
    const afterNext = points[Math.min(points.length - 1, index + 2)];
    const cp1x = current.x + (next.x - previous.x) / 6;
    const cp1y = current.y + (next.y - previous.y) / 6;
    const cp2x = next.x - (afterNext.x - current.x) / 6;
    const cp2y = next.y - (afterNext.y - current.y) / 6;

    segments.push(
      `C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${next.x} ${next.y}`,
    );
  }

  return segments.join(" ");
};

export const MyComposition = () => {
  return (
    <Composition
      id="DataStoryEngine"
      component={DataStoryEngine}
      durationInFrames={DURATION_FRAMES}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
      defaultProps={
        {
          title: zhCopy.title,
          subtitle: zhCopy.subtitle,
          unit: zhCopy.valueUnit,
          data: sourceSeries,
        } satisfies DataStoryProps
      }
    />
  );
};

const DataStoryEngine: React.FC<DataStoryProps> = ({
  title,
  subtitle,
  unit,
  data,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seconds = frame / fps;
  const activeIndex = getActiveBeatIndex(seconds);
  const activeBeat = storyBeats[activeIndex];
  const localFrame = frame - activeBeat.start * fps;
  const sceneEnter = spring({
    frame: Math.max(0, localFrame),
    fps,
    config: { damping: 170, stiffness: 54, mass: 0.95 },
  });
  const linearProgress = getLinearProgress(frame);
  const chart = useMemo(() => getChartGeometry(data), [data]);
  const value = getValueAtProgress(data, linearProgress);
  const previousValue = getValueAtProgress(data, clamp(linearProgress - 0.006));
  const velocity = value - previousValue;
  const activeDataIndex = Math.min(
    data.length - 1,
    Math.round(linearProgress * (data.length - 1)),
  );
  const activeDatum = data[activeDataIndex];
  const xShift = getTrackingShift(chart, linearProgress);

  return (
    <AbsoluteFill lang={APP_LOCALE} style={styles.stage}>
      <AmbientField activeBeat={activeBeat} />
      <div style={styles.cameraLayer}>
        <SoftGrid chart={chart} xShift={xShift} />
        <DataCurve
          activeBeat={activeBeat}
          chart={chart}
          progress={linearProgress}
          xShift={xShift}
        />
      </div>
      <HeaderBlock
        activeBeat={activeBeat}
        sceneEnter={sceneEnter}
        subtitle={subtitle}
        title={title}
      />
      <MetricBlock
        activeBeat={activeBeat}
        activeDatum={activeDatum}
        unit={unit}
        value={value}
        velocity={velocity}
      />
      <TimeAxis
        activeDataIndex={activeDataIndex}
        activeBeat={activeBeat}
        chart={chart}
        data={data}
        progress={linearProgress}
        xShift={xShift}
      />
      <div style={styles.vignette} />
    </AbsoluteFill>
  );
};

const AmbientField: React.FC<{ activeBeat: StoryBeat }> = ({ activeBeat }) => {
  return (
    <AbsoluteFill style={styles.background}>
      <div
        style={{
          ...styles.aurora,
          background: `
            radial-gradient(circle at 26% 22%, ${activeBeat.color}2f, transparent 34%),
            radial-gradient(circle at 72% 36%, ${activeBeat.accent}24, transparent 36%),
            linear-gradient(135deg, #11100f 0%, #171a18 44%, #0c1414 100%)
          `,
        }}
      />
      <div style={styles.lightSweep} />
      <div style={styles.grain} />
    </AbsoluteFill>
  );
};

const SoftGrid: React.FC<{ chart: ChartGeometry; xShift: number }> = ({
  chart,
  xShift,
}) => {
  const horizontalLines = Array.from({ length: 5 }, (_, index) => index);
  const verticalLines = Array.from({ length: 6 }, (_, index) => index);

  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      style={styles.chartSvg}
    >
      <defs>
        <linearGradient id="grid-fade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="#f4efe4" stopOpacity="0" />
          <stop offset="18%" stopColor="#f4efe4" stopOpacity="0.12" />
          <stop offset="82%" stopColor="#f4efe4" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#f4efe4" stopOpacity="0" />
        </linearGradient>
      </defs>
      {horizontalLines.map((line) => {
        const y = chart.top + (line / (horizontalLines.length - 1)) * chart.height;
        return (
          <line
            key={`h-${line}`}
            x1={chart.left - 28}
            x2={chart.left + chart.width + 120}
            y1={y}
            y2={y}
            stroke="url(#grid-fade)"
            strokeWidth="1"
          />
        );
      })}
      <g transform={`translate(${xShift} 0)`}>
        {verticalLines.map((line) => {
          const x = chart.left + (line / (verticalLines.length - 1)) * chart.width;
          return (
            <line
              key={`v-${line}`}
              x1={x}
              x2={x}
              y1={chart.top - 20}
              y2={chart.top + chart.height + 60}
              stroke="#f4efe4"
              strokeOpacity="0.055"
              strokeWidth="1"
            />
          );
        })}
      </g>
    </svg>
  );
};

const DataCurve: React.FC<{
  activeBeat: StoryBeat;
  chart: ChartGeometry;
  progress: number;
  xShift: number;
}> = ({ activeBeat, chart, progress, xShift }) => {
  const clippedWidth = chart.width * clamp(progress);
  const headPoint = getHeadPoint(chart, progress);

  return (
    <svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      style={styles.chartSvg}
    >
      <defs>
        <linearGradient id="data-line" x1={chart.left} x2={chart.left + chart.width}>
          <stop offset="0%" stopColor="#f4efe4" />
          <stop offset="55%" stopColor={activeBeat.color} />
          <stop offset="100%" stopColor={activeBeat.accent} />
        </linearGradient>
        <radialGradient id="head-glow">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="44%" stopColor={activeBeat.color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={activeBeat.accent} stopOpacity="0" />
        </radialGradient>
        <clipPath id="data-line-reveal">
          <rect
            height={chart.height + 180}
            width={clippedWidth}
            x={chart.left}
            y={chart.top - 90}
          />
        </clipPath>
      </defs>
      <g transform={`translate(${xShift} 0)`}>
        <path
          d={chart.path}
          fill="none"
          opacity="0.12"
          stroke="#f4efe4"
          strokeLinecap="round"
          strokeWidth="3"
        />
        <g clipPath="url(#data-line-reveal)">
          <path
            d={chart.path}
            fill="none"
            opacity="0.2"
            stroke={activeBeat.accent}
            strokeLinecap="round"
            strokeWidth="14"
          />
          <path
            d={chart.path}
            fill="none"
            stroke="url(#data-line)"
            strokeLinecap="round"
            strokeWidth="7"
          />
        </g>
        <g transform={`translate(${headPoint.x} ${headPoint.y})`}>
          <circle cx="0" cy="0" fill="url(#head-glow)" r="46" />
          <circle cx="0" cy="0" fill={activeBeat.color} opacity="0.88" r="11" />
          <circle cx="0" cy="0" fill="#fffdf7" r="4" />
        </g>
      </g>
    </svg>
  );
};

const HeaderBlock: React.FC<{
  activeBeat: StoryBeat;
  sceneEnter: number;
  subtitle: string;
  title: string;
}> = ({ activeBeat, sceneEnter, subtitle, title }) => {
  return (
    <div
      style={{
        ...styles.header,
        opacity: 0.82 + sceneEnter * 0.18,
      }}
    >
      <div style={styles.eyebrow}>{zhCopy.eyebrow}</div>
      <div style={styles.title}>{title}</div>
      <div style={styles.subtitle}>{subtitle}</div>
      <div style={styles.phaseChip}>
        <span style={{ ...styles.phaseDot, background: activeBeat.color }} />
        {activeBeat.title}
      </div>
    </div>
  );
};

const MetricBlock: React.FC<{
  activeBeat: StoryBeat;
  activeDatum: TimeSeriesPoint;
  unit: string;
  value: number;
  velocity: number;
}> = ({ activeBeat, activeDatum, unit, value, velocity }) => {
  const renderedValue = Math.round(value).toString();

  return (
    <div
      style={{
        ...styles.metric,
        borderColor: `${activeBeat.color}30`,
        boxShadow: `0 0 30px ${activeBeat.color}18`,
      }}
    >
      <div style={styles.metricLabel}>{zhCopy.currentSignal}</div>
      <div
        style={{
          ...styles.metricValue,
          color: activeBeat.color,
        }}
      >
        {renderedValue}
      </div>
      <div style={styles.metricUnit}>{unit}</div>
      <div style={styles.metricDivider} />
      <div style={styles.statRow}>
        <span>{zhCopy.velocity}</span>
        <strong style={{ color: activeBeat.color }}>
          {velocity >= 0 ? "+" : ""}
          {velocity.toFixed(1)}
        </strong>
      </div>
      <div style={styles.statRow}>
        <span>{zhCopy.temporalFocus}</span>
        <strong>{activeDatum.label}</strong>
      </div>
      <p style={styles.narrative}>{activeBeat.subtitle}</p>
    </div>
  );
};

const TimeAxis: React.FC<{
  activeDataIndex: number;
  activeBeat: StoryBeat;
  chart: ChartGeometry;
  data: TimeSeriesPoint[];
  progress: number;
  xShift: number;
}> = ({ activeDataIndex, activeBeat, chart, data, progress, xShift }) => {
  return (
    <div style={styles.timeAxis}>
      <div style={styles.axisLine} />
      <div
        style={{
          ...styles.axisFill,
          background: `linear-gradient(90deg, #f4efe4, ${activeBeat.color})`,
          width: `${progress * chart.width}px`,
          transform: `translateX(${xShift}px)`,
        }}
      />
      <div
        style={{
          ...styles.axisTicks,
          transform: `translateX(${xShift}px)`,
          width: chart.width,
        }}
      >
        {data.map((point, index) => {
          const isActive = index === activeDataIndex;
          const x = (index / (data.length - 1)) * chart.width;
          return (
            <div
              key={point.label}
              style={{
                ...styles.axisTick,
                left: x,
                opacity: index <= activeDataIndex ? 0.95 : 0.34,
              }}
            >
              <span
                style={{
                  ...styles.axisDot,
                  background: isActive ? activeBeat.color : "#f4efe4",
                  boxShadow: isActive ? `0 0 14px ${activeBeat.color}88` : "none",
                }}
              />
              <span style={styles.axisLabel}>{point.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const glass: CSSProperties = {
  background:
    "linear-gradient(145deg, rgba(255,255,255,0.075), rgba(255,255,255,0.025))",
  border: "1px solid rgba(255,255,255,0.12)",
};

const styles: Record<string, CSSProperties> = {
  stage: {
    background: "#11100f",
    color: "#f4efe4",
    fontFamily: CHINESE_FONT_STACK,
    overflow: "hidden",
    overflowWrap: "normal",
    wordBreak: "keep-all",
  },
  background: {
    overflow: "hidden",
  },
  aurora: {
    position: "absolute",
    inset: -80,
  },
  lightSweep: {
    position: "absolute",
    left: 140,
    top: 190,
    width: 1540,
    height: 560,
    background:
      "linear-gradient(110deg, transparent 0%, rgba(244,239,228,0.08) 42%, transparent 72%)",
    mixBlendMode: "screen",
  },
  grain: {
    position: "absolute",
    inset: 0,
    backgroundImage:
      "radial-gradient(circle at 20% 30%, rgba(255,255,255,0.12) 0 1px, transparent 1px)",
    backgroundSize: "22px 24px",
    mixBlendMode: "overlay",
    opacity: 0.08,
  },
  cameraLayer: {
    position: "absolute",
    inset: 0,
    transformOrigin: "47% 54%",
  },
  chartSvg: {
    position: "absolute",
    inset: 0,
    overflow: "visible",
  },
  header: {
    position: "absolute",
    left: 92,
    top: 86,
    width: 820,
  },
  eyebrow: {
    color: "rgba(244,239,228,0.54)",
    fontSize: 16,
    fontWeight: 640,
    letterSpacing: 1.4,
    marginBottom: 20,
  },
  title: {
    color: "rgba(244,239,228,0.92)",
    fontSize: 68,
    fontWeight: 780,
    letterSpacing: 0,
    lineHeight: 1,
    textShadow: "0 0 32px rgba(244,239,228,0.1)",
  },
  subtitle: {
    color: "rgba(244,239,228,0.62)",
    fontSize: 25,
    fontWeight: 430,
    letterSpacing: 0,
    lineHeight: 1.36,
    marginTop: 18,
  },
  phaseChip: {
    ...glass,
    alignItems: "center",
    borderRadius: 999,
    display: "inline-flex",
    fontSize: 17,
    fontWeight: 620,
    gap: 11,
    marginTop: 28,
    padding: "11px 17px",
  },
  phaseDot: {
    borderRadius: 999,
    display: "block",
    height: 9,
    width: 9,
  },
  metric: {
    ...glass,
    borderRadius: 18,
    position: "absolute",
    right: 96,
    top: 128,
    width: 392,
    padding: "26px 28px 28px",
    transformOrigin: "100% 0",
  },
  metricLabel: {
    color: "rgba(244,239,228,0.48)",
    fontSize: 14,
    fontWeight: 720,
    letterSpacing: 1.4,
    marginBottom: 13,
  },
  metricValue: {
    fontFeatureSettings: '"tnum"',
    fontSize: 94,
    fontVariantNumeric: "tabular-nums",
    fontWeight: 780,
    letterSpacing: 0,
    lineHeight: 0.95,
  },
  metricUnit: {
    color: "rgba(244,239,228,0.5)",
    fontSize: 17,
    fontWeight: 560,
    marginTop: 10,
  },
  metricDivider: {
    background:
      "linear-gradient(90deg, rgba(244,239,228,0.28), rgba(244,239,228,0.02))",
    height: 1,
    margin: "24px 0 17px",
  },
  statRow: {
    alignItems: "center",
    color: "rgba(244,239,228,0.62)",
    display: "flex",
    fontSize: 16,
    justifyContent: "space-between",
    marginTop: 12,
  },
  narrative: {
    color: "rgba(244,239,228,0.62)",
    fontSize: 17,
    lineHeight: 1.44,
    margin: "22px 0 0",
  },
  timeAxis: {
    bottom: 78,
    height: 58,
    left: 170,
    overflow: "hidden",
    position: "absolute",
    right: 170,
  },
  axisLine: {
    background: "rgba(244,239,228,0.16)",
    height: 2,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  axisFill: {
    height: 2,
    left: 0,
    position: "absolute",
    top: 0,
  },
  axisTicks: {
    height: 50,
    left: 0,
    position: "absolute",
    top: 18,
  },
  axisTick: {
    alignItems: "center",
    color: "rgba(244,239,228,0.64)",
    display: "flex",
    flexDirection: "column",
    fontSize: 12,
    fontWeight: 610,
    gap: 8,
    position: "absolute",
    transform: "translateX(-50%)",
    width: 92,
  },
  axisDot: {
    borderRadius: 999,
    display: "block",
    height: 7,
    width: 7,
  },
  axisLabel: {
    textAlign: "center",
    whiteSpace: "nowrap",
  },
  vignette: {
    background:
      "radial-gradient(circle at 50% 48%, transparent 0%, transparent 52%, rgba(0,0,0,0.42) 86%, rgba(0,0,0,0.72) 100%)",
    inset: 0,
    pointerEvents: "none",
    position: "absolute",
  },
};
