/**
 * ActivityCenterShape — Konva shape for activity (process step) centers.
 *
 * Renders a two-part rectangle:
 *   - Colored header bar (pharma activity type color) with label + operation tag
 *   - White body with mini data box showing PT, ET, Yield, Operators
 *   - In-Line = solid border, Off-Line = dashed border
 *
 * This is the primary workhorse shape — one per process step on the VSM canvas.
 */

import React from "react";
import { Group, Rect, Text } from "react-konva";
import { ActivityCenter } from "../types";
import { CANVAS_SETTINGS, getActivityMeta } from "../constants";
import { ShapeProps } from "./shapeProps";

export function ActivityCenterShape({
  center,
  isSelected,
  isConnectionSource,
  connectionMode,
  onClick,
  onDragEnd,
  onContextMenu,
  onDoubleClick,
}: ShapeProps<ActivityCenter>) {
  const meta = getActivityMeta(center.pharmaType);
  const headerColor = meta?.color || "#DBEAFE";
  const borderColor = meta?.borderColor || "#3B82F6";
  const isOffLine = center.lineType === "off_line";
  const w = center.size.width;
  const h = center.size.height;
  const pt = center.variables.process_time || 0;
  const et =
    (center.variables.pre_time || 0) +
    pt +
    (center.variables.post_time || 0) +
    (center.variables.cip_time || 0) +
    (center.variables.sip_time || 0);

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
      {/* Selection / connection-source highlight */}
      {(isSelected || isConnectionSource) && (
        <Rect
          x={-3}
          y={-3}
          width={w + 6}
          height={h + 6}
          stroke={CANVAS_SETTINGS.colors.selection}
          strokeWidth={2}
          dash={isConnectionSource ? [6, 3] : undefined}
          cornerRadius={4}
          listening={false}
        />
      )}

      {/* Header bar */}
      <Rect
        x={0}
        y={0}
        width={w}
        height={24}
        fill={headerColor}
        stroke={borderColor}
        strokeWidth={1.5}
        dash={isOffLine ? [4, 2] : undefined}
        cornerRadius={[4, 4, 0, 0]}
      />
      <Text
        x={4}
        y={4}
        width={w - (center.operationTag ? 28 : 8)}
        height={16}
        text={center.label}
        fontSize={11}
        fontStyle="bold"
        fill="#333"
        ellipsis
        listening={false}
      />

      {/* Operation tag badge */}
      {center.operationTag && (
        <>
          <Rect
            x={w - 22}
            y={2}
            width={20}
            height={16}
            fill={borderColor}
            cornerRadius={3}
            listening={false}
          />
          <Text
            x={w - 22}
            y={4}
            width={20}
            height={14}
            text={center.operationTag}
            fontSize={9}
            fontStyle="bold"
            fill="#fff"
            align="center"
            listening={false}
          />
        </>
      )}

      {/* Body */}
      <Rect
        x={0}
        y={24}
        width={w}
        height={h - 24}
        fill="#fff"
        stroke={borderColor}
        strokeWidth={1}
        dash={isOffLine ? [4, 2] : undefined}
        cornerRadius={[0, 0, 4, 4]}
      />

      {/* Mini data box */}
      <Text x={6} y={30} text={`PT: ${pt} min`} fontSize={9} fill="#555" listening={false} />
      <Text x={w / 2 + 2} y={30} text={`ET: ${et} min`} fontSize={9} fill="#555" listening={false} />
      <Text x={6} y={44} text={`Y: ${center.variables.yield_rate || 100}%`} fontSize={9} fill="#555" listening={false} />
      <Text x={w / 2 + 2} y={44} text={`Op: ${center.operators}`} fontSize={9} fill="#555" listening={false} />

      {/* Line type indicator */}
      <Text
        x={6}
        y={h - 14}
        text={isOffLine ? "OFF-LINE" : "IN-LINE"}
        fontSize={7}
        fill={isOffLine ? "#9CA3AF" : "#2563EB"}
        fontStyle="bold"
        listening={false}
      />
    </Group>
  );
}
