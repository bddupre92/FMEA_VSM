/**
 * InformationFlowShape — Konva line for information flow connections.
 *
 * Renders different styles based on InformationFlowType:
 *   - Manual = thin dashed straight arrow
 *   - Electronic = zigzag (lightning bolt) line with arrow
 *
 * Information flows are drawn in blue to distinguish from black material flows.
 */

import React from "react";
import { Group, Arrow, Line, Text } from "react-konva";
import { VsmConnection, VsmCenter } from "../types";
import { CANVAS_SETTINGS } from "../constants";

interface Props {
  connection: VsmConnection;
  fromCenter: VsmCenter;
  toCenter: VsmCenter;
}

/** Generate zigzag (electronic) path points between two endpoints */
function buildZigzagPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments = 6,
  amplitude = 8,
): number[] {
  const points: number[] = [x1, y1];
  const dx = (x2 - x1) / segments;
  const dy = (y2 - y1) / segments;

  // Perpendicular direction
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const px = -dy / len * amplitude;
  const py = dx / len * amplitude;

  for (let i = 1; i < segments; i++) {
    const baseX = x1 + dx * i;
    const baseY = y1 + dy * i;
    const sign = i % 2 === 0 ? 1 : -1;
    points.push(baseX + px * sign, baseY + py * sign);
  }

  points.push(x2, y2);
  return points;
}

export function InformationFlowShape({ connection, fromCenter, toCenter }: Props) {
  const fromX = fromCenter.position.x + fromCenter.size.width;
  const fromY = fromCenter.position.y + fromCenter.size.height / 2;
  const toX = toCenter.position.x;
  const toY = toCenter.position.y + toCenter.size.height / 2;

  const color = CANVAS_SETTINGS.colors.connectionInfo;
  const isElectronic = connection.informationFlowType === "electronic";

  const midX = (fromX + toX) / 2;
  const midY = (fromY + toY) / 2;

  if (isElectronic) {
    // Zigzag (lightning bolt) line for electronic info flow
    const zigzagPoints = buildZigzagPoints(fromX, fromY, toX, toY, 8, 6);
    return (
      <Group>
        <Line
          points={zigzagPoints}
          stroke={color}
          strokeWidth={1.5}
          listening={false}
        />
        {/* Arrow head at end */}
        <Arrow
          points={[zigzagPoints[zigzagPoints.length - 4], zigzagPoints[zigzagPoints.length - 3], toX, toY]}
          pointerLength={6}
          pointerWidth={4}
          fill={color}
          stroke={color}
          strokeWidth={1.5}
          listening={false}
        />
        {connection.label && (
          <Text
            x={midX - 20}
            y={midY - 16}
            text={connection.label}
            fontSize={9}
            fill="#666"
            listening={false}
          />
        )}
      </Group>
    );
  }

  // Manual information flow — thin dashed straight arrow
  return (
    <Group>
      <Arrow
        points={[fromX, fromY, toX, toY]}
        pointerLength={6}
        pointerWidth={4}
        fill={color}
        stroke={color}
        strokeWidth={1.5}
        dash={[6, 3]}
        listening={false}
      />
      {connection.label && (
        <Text
          x={midX - 20}
          y={midY - 14}
          text={connection.label}
          fontSize={9}
          fill="#666"
          listening={false}
        />
      )}
    </Group>
  );
}
