/**
 * DataBoxShape — Konva shape for standalone data boxes.
 *
 * Renders a rectangular table of key-value entries. Used for displaying
 * summary data or notes that aren't tied to a specific activity center.
 * Each entry shows as "Label: Value" in a row.
 */

import React from "react";
import { Group, Rect, Text, Line } from "react-konva";
import { DataBoxCenter } from "../types";
import { CANVAS_SETTINGS } from "../constants";
import { ShapeProps } from "./shapeProps";

const ROW_HEIGHT = 16;
const HEADER_HEIGHT = 20;

export function DataBoxShape({
  center,
  isSelected,
  isConnectionSource,
  connectionMode,
  onClick,
  onDragEnd,
  onContextMenu,
  onDoubleClick,
}: ShapeProps<DataBoxCenter>) {
  const w = center.size.width;
  const entries = center.entries || [];
  const h = Math.max(center.size.height, HEADER_HEIGHT + entries.length * ROW_HEIGHT + 4);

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
          x={-3}
          y={-3}
          width={w + 6}
          height={h + 6}
          stroke={CANVAS_SETTINGS.colors.selection}
          strokeWidth={2}
          dash={isConnectionSource ? [6, 3] : undefined}
          cornerRadius={3}
          listening={false}
        />
      )}

      {/* Box background */}
      <Rect
        x={0}
        y={0}
        width={w}
        height={h}
        fill="#FFFBEB"
        stroke="#D97706"
        strokeWidth={1}
        cornerRadius={3}
      />

      {/* Header */}
      <Rect
        x={0}
        y={0}
        width={w}
        height={HEADER_HEIGHT}
        fill="#FEF3C7"
        stroke="#D97706"
        strokeWidth={1}
        cornerRadius={[3, 3, 0, 0]}
      />
      <Text
        x={4}
        y={3}
        width={w - 8}
        text={center.label || "Data Box"}
        fontSize={10}
        fontStyle="bold"
        fill="#92400E"
        ellipsis
        listening={false}
      />

      {/* Entries */}
      {entries.map((entry, idx) => (
        <React.Fragment key={idx}>
          {/* Separator line */}
          {idx > 0 && (
            <Line
              points={[4, HEADER_HEIGHT + idx * ROW_HEIGHT, w - 4, HEADER_HEIGHT + idx * ROW_HEIGHT]}
              stroke="#E5E7EB"
              strokeWidth={0.5}
              listening={false}
            />
          )}
          {/* Key */}
          <Text
            x={4}
            y={HEADER_HEIGHT + idx * ROW_HEIGHT + 2}
            width={w * 0.45}
            text={entry.label}
            fontSize={9}
            fill="#555"
            ellipsis
            listening={false}
          />
          {/* Value */}
          <Text
            x={w * 0.48}
            y={HEADER_HEIGHT + idx * ROW_HEIGHT + 2}
            width={w * 0.48}
            text={entry.value}
            fontSize={9}
            fontStyle="bold"
            fill="#333"
            ellipsis
            listening={false}
          />
        </React.Fragment>
      ))}

      {/* Empty state */}
      {entries.length === 0 && (
        <Text
          x={4}
          y={HEADER_HEIGHT + 4}
          width={w - 8}
          text="No entries"
          fontSize={9}
          fill="#aaa"
          align="center"
          listening={false}
        />
      )}
    </Group>
  );
}
