/**
 * MaterialFlowShape — Konva arrow for material flow connections.
 *
 * Renders different styles based on MaterialFlowType:
 *   - Push = solid thick arrow (default)
 *   - Pull = dashed arrow (hollow feel)
 *   - FIFO = solid arrow with "FIFO" label
 *   - Sequenced = solid arrow with sequence label
 *
 * Arrows go from right edge of source → left edge of target.
 */

import React from "react";
import { Group, Arrow, Text, Rect } from "react-konva";
import { VsmConnection, VsmCenter } from "../types";
import { CANVAS_SETTINGS } from "../constants";

interface Props {
  connection: VsmConnection;
  fromCenter: VsmCenter;
  toCenter: VsmCenter;
}

export function MaterialFlowShape({ connection, fromCenter, toCenter }: Props) {
  // Right edge of source → left edge of target
  const fromX = fromCenter.position.x + fromCenter.size.width;
  const fromY = fromCenter.position.y + fromCenter.size.height / 2;
  const toX = toCenter.position.x;
  const toY = toCenter.position.y + toCenter.size.height / 2;

  const color = CANVAS_SETTINGS.colors.connectionMaterial;
  const flowType = connection.materialFlowType || "push";

  // Determine line style based on flow type
  const dash = flowType === "pull" ? [8, 4] : undefined;
  const strokeWidth = 2;

  // Label for FIFO or sequenced flows
  const showFlowLabel = flowType === "fifo" || flowType === "sequenced";
  const flowLabel = flowType === "fifo" ? "FIFO" : flowType === "sequenced" ? "SEQ" : "";
  const midX = (fromX + toX) / 2;
  const midY = (fromY + toY) / 2;

  return (
    <Group>
      <Arrow
        points={[fromX, fromY, toX, toY]}
        pointerLength={8}
        pointerWidth={6}
        fill={color}
        stroke={color}
        strokeWidth={strokeWidth}
        dash={dash}
        listening={false}
      />

      {/* Flow type label (FIFO/SEQ) */}
      {showFlowLabel && (
        <>
          <Rect
            x={midX - 14}
            y={midY - 18}
            width={28}
            height={14}
            fill="#fff"
            stroke={color}
            strokeWidth={0.5}
            cornerRadius={2}
            listening={false}
          />
          <Text
            x={midX - 14}
            y={midY - 17}
            width={28}
            text={flowLabel}
            fontSize={8}
            fontStyle="bold"
            fill={color}
            align="center"
            listening={false}
          />
        </>
      )}

      {/* Connection label */}
      {connection.label && (
        <Text
          x={midX - 25}
          y={midY - (showFlowLabel ? 32 : 16)}
          text={connection.label}
          fontSize={9}
          fill="#666"
          listening={false}
        />
      )}
    </Group>
  );
}
