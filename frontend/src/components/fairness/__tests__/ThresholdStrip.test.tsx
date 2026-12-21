// @vitest-environment happy-dom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ThresholdStrip, type TestPoint } from '../ThresholdStrip';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_POINTS: TestPoint[] = [
  { prob: 0.45, age: 24, y: 0 },
  { prob: 0.62, age: 26, y: 1 },
  { prob: 0.85, age: 28, y: 1 },
  { prob: 0.40, age: 38, y: 0 },
  { prob: 0.72, age: 42, y: 1 },
  { prob: 0.90, age: 51, y: 1 },
];

describe('ThresholdStrip', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  it('updates displayed threshold, approval gap, accuracy, and cost when preset buttons are clicked', async () => {
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(ThresholdStrip, { testPoints: SAMPLE_POINTS, initialThreshold: 0.8, costOptimalThreshold: 0.8 }));
    });

    // At 0.80: under30 approved=1/3 (33.3%), 30+ approved=1/3 (33.3%), gap=0.0%,
    // FN=2 (0.62, 0.72), FP=0 -> accuracy = 4/6 = 66.7%, cost = 2
    expect(container.textContent).toContain('threshold = 0.80');
    expect(container.textContent).toContain('66.7%');

    const standardBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('0.50 standard')
    );
    expect(standardBtn).toBeDefined();

    await act(async () => {
      standardBtn?.click();
    });

    // At 0.50: all good (0.62, 0.85, 0.72, 0.90) approved and both bad (0.45, 0.40) rejected -> accuracy = 100.0%, cost = 0
    expect(container.textContent).toContain('threshold = 0.50');
    expect(container.textContent).toContain('100.0%');

    await act(async () => {
      root.unmount();
    });
  });

  it('renders honest empty state when testPoints is empty', async () => {
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(ThresholdStrip, { testPoints: [] }));
    });

    expect(container.textContent).toContain('Test-set probabilities are not available yet');

    await act(async () => {
      root.unmount();
    });
  });
});
