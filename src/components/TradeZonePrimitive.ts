import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
  UTCTimestamp,
} from 'lightweight-charts';
import type { TradingSignalRecord } from '../engine/taEngine';

interface ComputedZoneGeometry {
  startX: number;
  endX: number;
  entryY: number;
  slY: number;
  tp1Y: number;
  tp2Y: number;
  tp3Y: number;
  setup: TradingSignalRecord;
}

function formatTagPrice(value: number): string {
  if (value >= 1000) {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (value >= 10) {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    });
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
}

class ZoneBackgroundRenderer implements IPrimitivePaneRenderer {
  private readonly geometry: ComputedZoneGeometry | null;

  constructor(geometry: ComputedZoneGeometry | null) {
    this.geometry = geometry;
  }

  draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const geom = this.geometry;
    if (!geom) return;

    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      const startX = Math.max(0, Math.min(geom.startX, mediaSize.width));
      const endX = Math.max(startX + 40, mediaSize.width - 6);
      const width = Math.max(0, endX - startX);
      if (width <= 2) return;

      context.save();

      // 1. Risk Zone (Entry <-> Stop Loss) shaded crimson gradient
      const riskTop = Math.min(geom.entryY, geom.slY);
      const riskHeight = Math.abs(geom.slY - geom.entryY);
      if (riskHeight > 0.5) {
        const riskGrad = context.createLinearGradient(startX, 0, endX, 0);
        riskGrad.addColorStop(0, 'rgba(239, 68, 68, 0.22)');
        riskGrad.addColorStop(0.55, 'rgba(239, 68, 68, 0.09)');
        riskGrad.addColorStop(1, 'rgba(239, 68, 68, 0.03)');
        context.fillStyle = riskGrad;
        context.fillRect(startX, riskTop, width, riskHeight);
      }

      // 2. Reward Zone (Entry <-> TP3) shaded emerald gradient
      const rewardTop = Math.min(geom.entryY, geom.tp3Y);
      const rewardHeight = Math.abs(geom.tp3Y - geom.entryY);
      if (rewardHeight > 0.5) {
        const rewardGrad = context.createLinearGradient(startX, 0, endX, 0);
        rewardGrad.addColorStop(0, 'rgba(16, 185, 129, 0.20)');
        rewardGrad.addColorStop(0.55, 'rgba(16, 185, 129, 0.08)');
        rewardGrad.addColorStop(1, 'rgba(16, 185, 129, 0.03)');
        context.fillStyle = rewardGrad;
        context.fillRect(startX, rewardTop, width, rewardHeight);
      }

      // 3. Horizontal price level lines from signal candle to right edge
      const drawLevelLine = (y: number, color: string, dashed = false, lineWidth = 1.25) => {
        if (y < -20 || y > mediaSize.height + 20) return;
        context.beginPath();
        context.strokeStyle = color;
        context.lineWidth = lineWidth;
        context.setLineDash(dashed ? [4, 4] : []);
        context.moveTo(startX, Math.round(y) + 0.5);
        context.lineTo(endX, Math.round(y) + 0.5);
        context.stroke();
      };

      drawLevelLine(geom.slY, 'rgba(239, 68, 68, 0.9)', false, 1.5);
      drawLevelLine(geom.entryY, 'rgba(148, 163, 184, 0.85)', true, 1.25);
      drawLevelLine(geom.tp1Y, 'rgba(16, 185, 129, 0.88)', false, 1.25);
      drawLevelLine(geom.tp2Y, 'rgba(16, 185, 129, 0.85)', false, 1.25);
      drawLevelLine(geom.tp3Y, 'rgba(16, 185, 129, 0.92)', false, 1.5);

      context.restore();
    });
  }
}

class ZoneLabelRenderer implements IPrimitivePaneRenderer {
  private readonly geometry: ComputedZoneGeometry | null;

  constructor(geometry: ComputedZoneGeometry | null) {
    this.geometry = geometry;
  }

  draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const geom = this.geometry;
    if (!geom) return;

    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      const rightAnchor = mediaSize.width - 10;
      const hitSet = new Set(geom.setup.targetEvents.map((e) => e.label));

      const labels: Array<{
        y: number;
        text: string;
        bg: string;
        textColor: string;
        border: string;
      }> = [
        {
          y: geom.slY,
          text: `SL ${formatTagPrice(geom.setup.levels.stopLoss)}`,
          bg: '#DC2626',
          textColor: '#FFFFFF',
          border: '#F87171',
        },
        {
          y: geom.entryY,
          text: `Entry ${formatTagPrice(geom.setup.levels.entry)}`,
          bg: '#334155',
          textColor: '#F8FAFC',
          border: '#64748B',
        },
        {
          y: geom.tp1Y,
          text: `TP1 ${formatTagPrice(geom.setup.levels.tp1)}${hitSet.has('TP1') ? ' ✓' : ''}`,
          bg: '#059669',
          textColor: '#FFFFFF',
          border: '#34D399',
        },
        {
          y: geom.tp2Y,
          text: `TP2 ${formatTagPrice(geom.setup.levels.tp2)}${hitSet.has('TP2') ? ' ✓' : ''}`,
          bg: '#059669',
          textColor: '#FFFFFF',
          border: '#34D399',
        },
        {
          y: geom.tp3Y,
          text: `TP3 ${formatTagPrice(geom.setup.levels.tp3)}${hitSet.has('TP3') ? ' ✓' : ''}`,
          bg: '#047857',
          textColor: '#FFFFFF',
          border: '#34D399',
        },
      ];

      context.save();
      context.font = '600 11px "IBM Plex Mono", monospace';
      context.textBaseline = 'middle';

      const placedYs: number[] = [];
      const tagHeight = 20;
      const minSpacing = 22;

      for (const item of labels) {
        if (item.y < 12 || item.y > mediaSize.height - 12) continue;

        // Avoid overlapping adjacent tags when zoomed far out
        let drawY = item.y;
        for (const prevY of placedYs) {
          if (Math.abs(drawY - prevY) < minSpacing) {
            drawY = prevY + (drawY >= prevY ? minSpacing : -minSpacing);
          }
        }
        placedYs.push(drawY);

        const textWidth = context.measureText(item.text).width;
        const padX = 7;
        const boxWidth = textWidth + padX * 2;
        const boxX = Math.max(8, rightAnchor - boxWidth);
        const boxY = Math.round(drawY - tagHeight / 2);

        context.fillStyle = item.bg;
        context.beginPath();
        context.roundRect(boxX, boxY, boxWidth, tagHeight, 3);
        context.fill();

        context.strokeStyle = item.border;
        context.lineWidth = 0.75;
        context.stroke();

        context.fillStyle = item.textColor;
        context.fillText(item.text, boxX + padX, Math.round(drawY) + 0.5);
      }

      context.restore();
    });
  }
}

class ZonePaneView implements IPrimitivePaneView {
  private readonly getGeometry: () => ComputedZoneGeometry | null;
  private readonly layer: PrimitivePaneViewZOrder;

  constructor(
    getGeometry: () => ComputedZoneGeometry | null,
    layer: PrimitivePaneViewZOrder
  ) {
    this.getGeometry = getGeometry;
    this.layer = layer;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return this.layer;
  }

  renderer(): IPrimitivePaneRenderer {
    const geom = this.getGeometry();
    return this.layer === 'bottom'
      ? new ZoneBackgroundRenderer(geom)
      : new ZoneLabelRenderer(geom);
  }
}

export class TradeZonePrimitive implements ISeriesPrimitive<Time> {
  private attachedParam: SeriesAttachedParameter<Time> | null = null;
  private setup: TradingSignalRecord | null = null;
  private latestCandleTime: number | null = null;
  private geometry: ComputedZoneGeometry | null = null;
  private readonly bgView: ZonePaneView;
  private readonly labelView: ZonePaneView;

  constructor() {
    this.bgView = new ZonePaneView(() => this.geometry, 'bottom');
    this.labelView = new ZonePaneView(() => this.geometry, 'top');
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.attachedParam = param;
    this.updateAllViews();
  }

  detached(): void {
    this.attachedParam = null;
    this.geometry = null;
  }

  setSetup(setup: TradingSignalRecord | null, latestCandleTime: number | null): void {
    this.setup = setup;
    this.latestCandleTime = latestCandleTime;
    this.updateAllViews();
    this.attachedParam?.requestUpdate();
  }

  updateAllViews(): void {
    if (!this.attachedParam || !this.setup) {
      this.geometry = null;
      return;
    }

    const { chart, series } = this.attachedParam;
    const { levels } = this.setup;

    const entryY = series.priceToCoordinate(levels.entry);
    const slY = series.priceToCoordinate(levels.stopLoss);
    const tp1Y = series.priceToCoordinate(levels.tp1);
    const tp2Y = series.priceToCoordinate(levels.tp2);
    const tp3Y = series.priceToCoordinate(levels.tp3);

    if (
      entryY === null ||
      slY === null ||
      tp1Y === null ||
      tp2Y === null ||
      tp3Y === null
    ) {
      this.geometry = null;
      return;
    }

    const timeScale = chart.timeScale();
    const rawStartX = timeScale.timeToCoordinate(this.setup.time as UTCTimestamp);
    const rawEndX =
      this.latestCandleTime !== null
        ? timeScale.timeToCoordinate(this.latestCandleTime as UTCTimestamp)
        : null;

    // If the entry candle is scrolled off to the left of the visible range, anchor at 0
    const visibleRange = timeScale.getVisibleRange();
    let startX: number;
    if (rawStartX !== null) {
      startX = rawStartX;
    } else if (visibleRange && Number(visibleRange.from) > this.setup.time) {
      startX = 0;
    } else {
      // Entry candle is scrolled off to the right — nothing to draw yet
      this.geometry = null;
      return;
    }

    const endX = rawEndX !== null ? rawEndX : startX + 200;

    this.geometry = {
      startX,
      endX,
      entryY,
      slY,
      tp1Y,
      tp2Y,
      tp3Y,
      setup: this.setup,
    };
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.bgView, this.labelView];
  }
}
