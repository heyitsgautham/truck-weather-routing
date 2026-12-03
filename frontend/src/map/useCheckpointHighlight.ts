import { useMap } from "@vis.gl/react-maplibre";
import { useCallback, useRef } from "react";

import { checkpointFeatureId, type CheckpointRef } from "../lib/geometry";
import { CHECKPOINT_SOURCE } from "./layers";

// Lets the panel light up a checkpoint dot through MapLibre feature state, so hovering a list
// row or a risk strip re-renders nothing.
export function useCheckpointHighlight(): (checkpoint: CheckpointRef | null) => void {
  const map = useMap().main?.getMap();
  const lit = useRef<number | null>(null);
  return useCallback(
    (checkpoint) => {
      if (map === undefined || map.getSource(CHECKPOINT_SOURCE) === undefined) return;
      if (lit.current !== null) {
        map.setFeatureState({ source: CHECKPOINT_SOURCE, id: lit.current }, { hover: false });
      }
      lit.current = checkpoint === null ? null : checkpointFeatureId(checkpoint);
      if (lit.current !== null) {
        map.setFeatureState({ source: CHECKPOINT_SOURCE, id: lit.current }, { hover: true });
      }
    },
    [map],
  );
}
