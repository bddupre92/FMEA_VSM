/**
 * KaizenBurstShape — Konva shape for improvement opportunity markers.
 *
 * Renders a 10-pointed starburst polygon colored by priority:
 *   - High = red (#E53E3E)
 *   - Medium = yellow (#F6E05E)
 *   - Low = green (#48BB78)
 *
 * Used in future-state VSMs to mark areas for improvement.
 */

import React from "react";
import { Group, Circle, Line, Text } from "react-konva";
import { KaizenBurstCenter } from "../types";
import { CANVAS_SETTINGS } from "../constants";
import { ShapeProps } from "./shapeProps";

const PRIORITY_COLORS: Record<string, string> = {
  high: "#E53E3E",
  medium: "#F6E05E",
  low: "#48BB78",
};

export function KaizenBurstShape({
  center,
  isSelected,
  isConnectionSource,
  connectionMode,
  onClick,
  onDragEnd,
  onContextMenu,
  onDoubleClick,
}: ShapeProps<KaizenBurstCenter>) {
  const cx = center.size.width / 2;
  const cy = center.size.height / 2;
  const outerR = Math.min(cx, cy);
  const innerR = outerR * 0.5;
  const spikes = 10;

  // Build starburst polygon points
  const points: number[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (Math.PI * i) / spikes - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    points.push(cx + r * Math.cos(angle), cy + r * Math.sin(angle));
  }

  const fillColor = PRIORITY_COLORS[center.priority] || "#F6E05E";

  return (
    <Group
      x={center.position.x}
      y={center.position.y}
      draggable={!connectionMode}
      onClick={() => onClick(center.id)}
      onTap={() => onClick(center.id)}
      onDblClick={() => onDoubleClick?.(center.id)}
      onDblTap={() => onDoubleClick?.(center.id)}
      onDragEnd={(e) => onDragEnd(center.id, e.target.x(), e.target.y())}
      onContextMenu={(e: { evt: MouseEvent }) => onContextMenu?.(center.id, e)}
    >
      {/* Selection highlight (circular) */}
      {(isSelected || isConnectionSource) && (
        <Circle
          x={cx}
          y={cy}
          radius={outerR + 4}
          stroke={CANVAS_SETTINGS.colors.selection}
          strokeWidth={2}
          dash={isConnectionSource ? [6, 3] : undefined}
          listening={false}
        />
      )}

      {/* Starburst polygon */}
      <Line
        points={points}
        closed
        fill={fillColor}
        stroke="#333"
        strokeWidth={1}
      />

      {/* Label */}
      <Text
        x={0}
        y={cy - 6}
        width={center.size.width}
        text={center.label || "!"}
        fontSize={10}
        fontStyle="bold"
        fill="#333"
        align="center"
        listening={false}
      />
    </Group>
  );
}
