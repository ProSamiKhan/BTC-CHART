import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';

interface CountdownDrawState {
  priceY: number;
  label: string;
  isBullish: boolean;
  shiftLeftForTag: boolean;
}

function formatCountdown(remainingSec: number, intervalSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSec));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (intervalSeconds >= 3600 || hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

class CountdownRenderer implements IPrimitivePaneRenderer {
  private readonly state: CountdownDrawState | null;

  constructor(state: CountdownDrawState | null) {
    this.state = state;
  }

  draw(target: Parameters<IPrimitivePaneRenderer['draw']>[0]): void {
    const state = this.state;
    if (!state) return;

    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      context.save();
      context.font = '600 11px "IBM Plex Mono", monospace';
      context.textBaseline = 'middle';

      const textWidth = context.measureText(state.label).width;
      const padX = 7;
      const boxWidth = textWidth + padX * 2;
      const boxHeight = 19;

      // Anchor cleanly on the right edge, shifting neatly left if an SL/TP tag sits at the same height
      const rightMargin = state.shiftLeftForTag ? 152 : 6;
      const boxX = Math.max(6, mediaSize.width - boxWidth - rightMargin);
      const desiredY = state.priceY + 12;
      const clampedY = Math.max(
        8,
        Math.min(mediaSize.height - boxHeight - 8, desiredY)
      );

      context.fillStyle = state.isBullish ? '#065F46' : '#991B1B';
      context.beginPath();
      context.roundRect(boxX, Math.round(clampedY), boxWidth, boxHeight, 3);
      context.fill();

      context.strokeStyle = state.isBullish ? '#10B981' : '#EF4444';
      context.lineWidth = 0.85;
      context.stroke();

      context.fillStyle = '#F8FAFC';
      context.fillText(
        state.label,
        boxX + padX,
        Math.round(clampedY + boxHeight / 2) + 0.5
      );

      context.restore();
    });
  }
}

class CountdownPaneView implements IPrimitivePaneView {
  private readonly getState: () => CountdownDrawState | null;

  constructor(getState: () => CountdownDrawState | null) {
    this.getState = getState;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return 'top';
  }

  renderer(): IPrimitivePaneRenderer {
    return new CountdownRenderer(this.getState());
  }
}

export class CandleCountdownPrimitive implements ISeriesPrimitive<Time> {
  private attachedParam: SeriesAttachedParameter<Time> | null = null;
  private latestCandle: { time: number; open: number; close: number } | null = null;
  private intervalSeconds = 900;
  private avoidPrices: number[] = [];
  private drawState: CountdownDrawState | null = null;
  private readonly view: CountdownPaneView;

  constructor() {
    this.view = new CountdownPaneView(() => this.drawState);
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.attachedParam = param;
    this.updateAllViews();
  }

  detached(): void {
    this.attachedParam = null;
    this.drawState = null;
  }

  setCandle(
    candle: { time: number; open: number; close: number } | null,
    intervalSeconds: number,
    avoidPrices: number[] = []
  ): void {
    this.latestCandle = candle;
    this.intervalSeconds = intervalSeconds;
    this.avoidPrices = avoidPrices;
    this.updateAllViews();
    this.attachedParam?.requestUpdate();
  }

  tick(): void {
    if (!this.attachedParam || !this.latestCandle) return;
    this.updateAllViews();
    this.attachedParam.requestUpdate();
  }

  updateAllViews(): void {
    if (!this.attachedParam || !this.latestCandle) {
      this.drawState = null;
      return;
    }

    const priceY = this.attachedParam.series.priceToCoordinate(
      this.latestCandle.close
    );
    if (priceY === null) {
      this.drawState = null;
      return;
    }

    const countdownCenterY = priceY + 21;
    let shiftLeftForTag = false;
    for (const lvlPrice of this.avoidPrices) {
      const lvlY = this.attachedParam.series.priceToCoordinate(lvlPrice);
      if (lvlY !== null && Math.abs(countdownCenterY - lvlY) < 22) {
        shiftLeftForTag = true;
        break;
      }
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const barCloseSec = this.latestCandle.time + this.intervalSeconds;
    const remainingSec = Math.max(0, barCloseSec - nowSec);

    this.drawState = {
      priceY,
      label: formatCountdown(remainingSec, this.intervalSeconds),
      isBullish: this.latestCandle.close >= this.latestCandle.open,
      shiftLeftForTag,
    };
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view];
  }
}
