/**
 * SwimLaneShape — Konva horizontal lane divider.
 *
 * Renders a full-width horizontal line with a label tag on the left side.
 * Used to visually separate areas of the VSM canvas (e.g., departments,
 * functional areas, or in-line vs. off-line zones).
 */

import React from "react";
import { Group, Rect, Line, Text } from "react-konva";
import { SwimLaneCenter } from "../types";
import { CANVAS_SETTINGS } from "../constants";
import { ShapeProps } from "./shapeProps";

export function SwimLaneShape({
  center,
  isSelected,
  isConnectionSource,
  connectionMode,
  onClick,
  onDragEnd,
  onContextMenu,
  onDoubleClick,
}: ShapeProps<SwimLaneCenter>) {
  const w = center.size.width || 3000;
  const labelText = center.laneLabel || center.label || "Lane";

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
      {/* Selection highlight */}
      {(isSelected || isConnectionSource) && (
        <Rect
          x={-2}
          y={-4}
          width={Math.min(w, 200)}
          height={center.size.height + 8}
          stroke={CANVAS_SETTINGS.colors.selection}
          strokeWidth={2}
          dash={isConnectionSource ? [6, 3] : undefined}
          listening={false}
        />
      )}

      {/* Horizontal divider line */}
      <Line
        points={[0, center.size.height / 2, w, center.size.height / 2]}
        stroke="#9CA3AF"
        strokeWidth={1}
        dash={[8, 4]}
      />

      {/* Label tag */}
      <Rect
        x={0}
        y={0}
        width={Math.max(80, labelText.length * 7 + 16)}
        height={center.size.height}
        fill="#F3F4F6"
        stroke="#9CA3AF"
        strokeWidth={1}
        cornerRadius={3}
      />
      <Text
        x={8}
        y={(center.size.height - 12) / 2}
        text={labelText}
        fontSize={10}
        fontStyle="bold"
        fill="#374151"
        listening={false}
      />
    </Group>
  );
}
