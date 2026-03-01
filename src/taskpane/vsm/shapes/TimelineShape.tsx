/**
 * TimelineShape — Konva VA/BVA/NVA timeline bar.
 *
 * Renders at the bottom of the VSM canvas, showing a horizontal stacked bar:
 *   - Green segments = Value-Add time (active processing)
 *   - Blue segments = Business Value-Add time (required but not customer value)
 *   - Red segments = Non-Value-Add time (wait, queue, inventory hold)
 *
 * Below the bar, total VA, BVA, NVA time, Lead Time, and PCE are displayed.
 * Segment width is proportional to duration.
 */

import React from "react";
import { Group, Rect, Line, Text } from "react-konva";
import { TimelineSegment, VsmMetrics } from "../types";

interface Props {
  /** Timeline segments to render */
  segments: TimelineSegment[];
  /** Calculated metrics (for summary row) */
  metrics?: VsmMetrics;
  /** X position of the timeline group */
  x: number;
  /** Y position of the timeline group */
  y: number;
  /** Total width available for the bar */
  totalWidth: number;
}

const BAR_HEIGHT = 30;
const LABEL_HEIGHT = 20;
const VA_COLOR = "#48BB78";
const BVA_COLOR = "#3B82F6";
const NVA_COLOR = "#E53E3E";

function getSegmentColor(seg: TimelineSegment): string {
  if (seg.valueCategory === "bva") return BVA_COLOR;
  if (seg.valueCategory === "nva") return NVA_COLOR;
  return seg.isValueAdd ? VA_COLOR : NVA_COLOR;
}

export function TimelineShape({ segments, metrics, x, y, totalWidth }: Props) {
  if (!segments || segments.length === 0) return null;

  const totalDuration = segments.reduce((sum, s) => sum + s.duration, 0);
  if (totalDuration === 0) return null;

  // Calculate segment widths proportionally
  const segmentRects: Array<{
    x: number;
    width: number;
    segment: TimelineSegment;
  }> = [];

  let currentX = 0;
  for (const seg of segments) {
    const segWidth = (seg.duration / totalDuration) * totalWidth;
    segmentRects.push({ x: currentX, width: segWidth, segment: seg });
    currentX += segWidth;
  }

  // Calculate totals by category
  const vaTime = segments.filter((s) => (s.valueCategory || (s.isValueAdd ? "va" : "nva")) === "va").reduce((sum, s) => sum + s.duration, 0);
  const bvaTime = segments.filter((s) => s.valueCategory === "bva").reduce((sum, s) => sum + s.duration, 0);
  const nvaTime = segments.filter((s) => (s.valueCategory || (s.isValueAdd ? "va" : "nva")) === "nva").reduce((sum, s) => sum + s.duration, 0);
  const hasBva = bvaTime > 0;

  return (
    <Group x={x} y={y}>
      {/* Title */}
      <Text
        x={0}
        y={0}
        text={hasBva ? "VA/BVA/NVA Timeline" : "VA/NVA Timeline"}
        fontSize={10}
        fontStyle="bold"
        fill="#333"
        listening={false}
      />

      {/* Bar outline */}
      <Rect
        x={0}
        y={LABEL_HEIGHT}
        width={totalWidth}
        height={BAR_HEIGHT}
        stroke="#999"
        strokeWidth={1}
        cornerRadius={2}
        listening={false}
      />

      {/* Segments */}
      {segmentRects.map(({ x: sx, width: sw, segment }, idx) => (
        <React.Fragment key={idx}>
          {/* Bar segment */}
          <Rect
            x={sx}
            y={LABEL_HEIGHT}
            width={Math.max(sw, 1)}
            height={BAR_HEIGHT}
            fill={getSegmentColor(segment)}
            opacity={0.8}
            listening={false}
          />
          {/* Segment label (if wide enough) */}
          {sw > 30 && (
            <Text
              x={sx + 2}
              y={LABEL_HEIGHT + 3}
              width={sw - 4}
              text={segment.label}
              fontSize={7}
              fill="#fff"
              fontStyle="bold"
              ellipsis
              listening={false}
            />
          )}
          {/* Duration label */}
          {sw > 20 && (
            <Text
              x={sx + 2}
              y={LABEL_HEIGHT + BAR_HEIGHT - 12}
              width={sw - 4}
              text={`${segment.duration}m`}
              fontSize={7}
              fill="#fff"
              listening={false}
            />
          )}
          {/* Separator line between segments */}
          {idx > 0 && (
            <Line
              points={[sx, LABEL_HEIGHT, sx, LABEL_HEIGHT + BAR_HEIGHT]}
              stroke="#fff"
              strokeWidth={1}
              listening={false}
            />
          )}
        </React.Fragment>
      ))}

      {/* Summary row below the bar */}
      <Group y={LABEL_HEIGHT + BAR_HEIGHT + 6}>
        {/* VA total */}
        <Rect x={0} y={0} width={10} height={10} fill={VA_COLOR} cornerRadius={1} listening={false} />
        <Text x={14} y={0} text={`VA: ${vaTime} min`} fontSize={9} fill="#333" listening={false} />

        {/* BVA total (only shown if any BVA segments exist) */}
        {hasBva && (
          <>
            <Rect x={totalWidth * 0.22} y={0} width={10} height={10} fill={BVA_COLOR} cornerRadius={1} listening={false} />
            <Text x={totalWidth * 0.22 + 14} y={0} text={`BVA: ${bvaTime} min`} fontSize={9} fill="#333" listening={false} />
          </>
        )}

        {/* NVA total */}
        <Rect x={totalWidth * (hasBva ? 0.44 : 0.3)} y={0} width={10} height={10} fill={NVA_COLOR} cornerRadius={1} listening={false} />
        <Text x={totalWidth * (hasBva ? 0.44 : 0.3) + 14} y={0} text={`NVA: ${nvaTime} min`} fontSize={9} fill="#333" listening={false} />

        {/* Lead Time */}
        <Text
          x={totalWidth * (hasBva ? 0.66 : 0.6)}
          y={0}
          text={`LT: ${metrics?.leadTime || vaTime + bvaTime + nvaTime} min`}
          fontSize={9}
          fontStyle="bold"
          fill="#333"
          listening={false}
        />

        {/* PCE */}
        {metrics && metrics.pce > 0 && (
          <Text
            x={totalWidth * (hasBva ? 0.85 : 0.82)}
            y={0}
            text={`PCE: ${(metrics.pce * 100).toFixed(1)}%`}
            fontSize={9}
            fontStyle="bold"
            fill={metrics.pce > 0.25 ? "#48BB78" : "#E53E3E"}
            listening={false}
          />
        )}
      </Group>
    </Group>
  );
}
