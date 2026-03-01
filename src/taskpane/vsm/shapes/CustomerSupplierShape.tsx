/**
 * CustomerSupplierShape — Konva shape for Customer or Supplier icons.
 *
 * Renders a factory outline (rectangle + triangular roof):
 *   - Customer = blue palette
 *   - Supplier = amber/yellow palette
 * Shows label and demand rate when available.
 */

import React from "react";
import { Group, Rect, Line, Text } from "react-konva";
import { CustomerSupplierCenter } from "../types";
import { CANVAS_SETTINGS } from "../constants";
import { ShapeProps } from "./shapeProps";

export function CustomerSupplierShape({
  center,
  isSelected,
  isConnectionSource,
  connectionMode,
  onClick,
  onDragEnd,
  onContextMenu,
  onDoubleClick,
}: ShapeProps<CustomerSupplierCenter>) {
  const w = center.size.width;
  const h = center.size.height;
  const isCustomer = center.role === "customer";

  const bodyFill = isCustomer ? "#DBEAFE" : "#FEF3C7";
  const bodyStroke = isCustomer ? "#3B82F6" : "#F59E0B";
  const roofFill = isCustomer ? "#93C5FD" : "#FCD34D";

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

      {/* Factory body (main rectangle) */}
      <Rect
        x={5}
        y={20}
        width={w - 10}
        height={h - 30}
        fill={bodyFill}
        stroke={bodyStroke}
        strokeWidth={1.5}
        cornerRadius={2}
      />

      {/* Factory roof (triangle) */}
      <Line
        points={[5, 20, w / 2, 5, w - 5, 20]}
        closed
        fill={roofFill}
        stroke={bodyStroke}
        strokeWidth={1}
      />

      {/* Label */}
      <Text
        x={0}
        y={25}
        width={w}
        text={center.label || (isCustomer ? "Customer" : "Supplier")}
        fontSize={9}
        fontStyle="bold"
        fill="#333"
        align="center"
        listening={false}
      />

      {/* Demand rate */}
      {center.demandRate > 0 && (
        <Text
          x={0}
          y={h - 14}
          width={w}
          text={`${center.demandRate}/${center.demandPeriod}`}
          fontSize={8}
          fill="#666"
          align="center"
          listening={false}
        />
      )}
    </Group>
  );
}
