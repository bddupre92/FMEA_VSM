/**
 * InventoryCenterShape — Konva shape for inventory (WIP buffer) centers.
 *
 * Renders as a red-bordered triangle (classic VSM inventory symbol)
 * with quantity count and days-of-supply label.
 */

import React from "react";
import { Group, Rect, Line, Text } from "react-konva";
import { InventoryCenter } from "../types";
import { CANVAS_SETTINGS } from "../constants";
import { ShapeProps } from "./shapeProps";

export function InventoryCenterShape({
  center,
  isSelected,
  isConnectionSource,
  connectionMode,
  onClick,
  onDragEnd,
  onContextMenu,
  onDoubleClick,
}: ShapeProps<InventoryCenter>) {
  const w = center.size.width;
  const h = center.size.height;
  const triPoints = [w / 2, 0, w, h - 10, 0, h - 10];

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
          listening={false}
        />
      )}

      {/* Triangle */}
      <Line
        points={triPoints}
        closed
        fill="#FEE2E2"
        stroke="#EF4444"
        strokeWidth={1.5}
      />

      {/* Quantity */}
      <Text
        x={0}
        y={h / 3}
        width={w}
        text={String(center.quantity)}
        fontSize={11}
        fontStyle="bold"
        fill="#333"
        align="center"
        listening={false}
      />

      {/* Days of supply */}
      <Text
        x={0}
        y={h - 8}
        width={w}
        text={`${center.daysOfSupply}d`}
        fontSize={8}
        fill="#888"
        align="center"
        listening={false}
      />
    </Group>
  );
}
