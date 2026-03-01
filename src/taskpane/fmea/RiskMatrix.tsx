/**
 * RiskMatrix — 10x10 Severity vs Occurrence risk matrix visualization.
 *
 * Uses Konva canvas to render a heatmap grid. Each FMEA item is plotted
 * as a dot at its (Severity, Occurrence) coordinates.
 */

import React, { useMemo } from "react";
import { Stage, Layer, Rect, Text, Circle, Group } from "react-konva";
import { FmeaItem } from "./types";

interface Props {
  items: Partial<FmeaItem>[];
  width?: number;
  height?: number;
}

const GRID_SIZE = 10;
const PADDING = 32;
const AXIS_LABEL_SIZE = 20;

export function RiskMatrix({ items, width = 340, height = 340 }: Props) {
  const cellW = (width - PADDING - AXIS_LABEL_SIZE) / GRID_SIZE;
  const cellH = (height - PADDING - AXIS_LABEL_SIZE) / GRID_SIZE;

  /** Get risk color for a (severity, occurrence) cell */
  const getCellColor = (sev: number, occ: number): string => {
    const risk = sev * occ;
    if (risk >= 50) return "#E53E3E";      // High risk — red
    if (risk >= 25) return "#ED8936";      // Medium-high — orange
    if (risk >= 10) return "#ECC94B";      // Medium — yellow
    return "#48BB78";                       // Low — green
  };

  /** Count items at each (severity, occurrence) coordinate */
  const itemPositions = useMemo(() => {
    const positions: Record<string, Partial<FmeaItem>[]> = {};
    items.forEach((item) => {
      if (item.severity && item.occurrence) {
        const key = `${item.severity}-${item.occurrence}`;
        if (!positions[key]) positions[key] = [];
        positions[key].push(item);
      }
    });
    return positions;
  }, [items]);

  return (
    <div>
      <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px 0" }}>
        Risk Matrix
      </h3>
      <p style={{ fontSize: 11, color: "#666", margin: "0 0 8px 0" }}>
        Severity (x) vs Occurrence (y). Dots represent FMEA items.
      </p>
      <Stage width={width} height={height}>
        <Layer>
          {/* Grid cells with risk-based coloring */}
          {Array.from({ length: GRID_SIZE }, (_, sevIdx) =>
            Array.from({ length: GRID_SIZE }, (_, occIdx) => {
              const sev = sevIdx + 1;
              const occ = occIdx + 1;
              const x = AXIS_LABEL_SIZE + sevIdx * cellW;
              const y = height - PADDING - (occIdx + 1) * cellH;
              return (
                <Rect
                  key={`${sev}-${occ}`}
                  x={x}
                  y={y}
                  width={cellW}
                  height={cellH}
                  fill={getCellColor(sev, occ)}
                  opacity={0.3}
                  stroke="#ddd"
                  strokeWidth={0.5}
                />
              );
            })
          )}

          {/* X-axis labels (Severity 1-10) */}
          {Array.from({ length: GRID_SIZE }, (_, i) => (
            <Text
              key={`x-${i}`}
              x={AXIS_LABEL_SIZE + i * cellW}
              y={height - PADDING + 4}
              width={cellW}
              height={16}
              text={String(i + 1)}
              fontSize={9}
              fill="#666"
              align="center"
            />
          ))}

          {/* Y-axis labels (Occurrence 1-10) */}
          {Array.from({ length: GRID_SIZE }, (_, i) => (
            <Text
              key={`y-${i}`}
              x={0}
              y={height - PADDING - (i + 1) * cellH}
              width={AXIS_LABEL_SIZE - 2}
              height={cellH}
              text={String(i + 1)}
              fontSize={9}
              fill="#666"
              align="right"
              verticalAlign="middle"
            />
          ))}

          {/* Axis titles */}
          <Text
            x={AXIS_LABEL_SIZE + (GRID_SIZE * cellW) / 2 - 20}
            y={height - 12}
            text="Severity"
            fontSize={10}
            fill="#333"
            fontStyle="bold"
          />
          <Text
            x={-2}
            y={4}
            text="OCC"
            fontSize={9}
            fill="#333"
            fontStyle="bold"
          />

          {/* Plot FMEA items as dots */}
          {Object.entries(itemPositions).map(([key, groupItems]) => {
            const [sev, occ] = key.split("-").map(Number);
            const x = AXIS_LABEL_SIZE + (sev - 0.5) * cellW;
            const y = height - PADDING - (occ - 0.5) * cellH;
            const count = groupItems.length;

            return (
              <Group key={key}>
                <Circle
                  x={x}
                  y={y}
                  radius={Math.min(cellW, cellH) * 0.3}
                  fill="#0078d4"
                  opacity={0.85}
                  stroke="#fff"
                  strokeWidth={1.5}
                />
                {count > 1 && (
                  <Text
                    x={x - 6}
                    y={y - 5}
                    text={String(count)}
                    fontSize={9}
                    fill="#fff"
                    fontStyle="bold"
                    width={12}
                    align="center"
                  />
                )}
              </Group>
            );
          })}
        </Layer>
      </Stage>
    </div>
  );
}
