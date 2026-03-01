/**
 * Shared prop interfaces for all VSM shape components.
 *
 * Every shape component receives the same interaction callbacks
 * (click, drag) plus shape-specific data via the `center` prop.
 */

import { VsmCenter } from "../types";

/** Common props passed to every shape component on the canvas */
export interface ShapeProps<T extends VsmCenter = VsmCenter> {
  center: T;
  isSelected: boolean;
  isConnectionSource: boolean;
  connectionMode: boolean;
  onClick: (centerId: string) => void;
  onDragEnd: (centerId: string, x: number, y: number) => void;
  onContextMenu?: (centerId: string, e: { evt: MouseEvent }) => void;
  onDoubleClick?: (centerId: string) => void;
}
