import math
from collections.abc import Sequence
from dataclasses import dataclass

from trips.domain.geo import LatLon
from trips.domain.path import RoutePath

SPACINGS_DEG = (0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0)
BUFFER_MI = 30.0
MI_PER_DEG_LAT = 69.1

# (row, column) on the lattice.
# Node (r, c) sits at (r * spacing, c * spacing).
# Cell (r, c) is the square with node (r, c) as its south-west corner.
Index = tuple[int, int]


@dataclass(frozen=True, slots=True)
class HeatmapGrid:
    spacing_deg: float
    nodes: tuple[LatLon, ...]


def heatmap_grid(paths: Sequence[RoutePath], max_nodes: int) -> HeatmapGrid:
    """The finest lattice whose corridor around the routes fits in max_nodes.

    Nodes sit on multiples of the spacing, so plans that overlap share them.
    The coarsest spacing is the fallback when nothing fits.
    """
    *finer, coarsest = SPACINGS_DEG
    for spacing in finer:
        nodes = _corridor(paths, spacing, stop_above=max_nodes)
        if len(nodes) <= max_nodes:
            return _grid(spacing, nodes)
    return _grid(coarsest, _corridor(paths, coarsest, stop_above=math.inf))


def _corridor(paths: Sequence[RoutePath], spacing: float, stop_above: float) -> set[Index]:
    """Nodes within BUFFER_MI of every lattice cell a route enters, the cell's corners included.

    Walks the routes cell by cell and stops early once there are more than stop_above nodes.
    """
    mi_per_row = spacing * MI_PER_DEG_LAT
    reach_rows = math.ceil(BUFFER_MI / mi_per_row)
    cells: set[Index] = set()
    nodes: set[Index] = set()
    for point in (point for path in paths for point in path.points):
        row, col = math.floor(point.lat / spacing), math.floor(point.lon / spacing)
        if (row, col) in cells:
            continue
        cells.add((row, col))
        poleward_lat = max(abs(row), abs(row + 1)) * spacing
        mi_per_col = mi_per_row * math.cos(math.radians(poleward_lat))
        reach_cols = math.ceil(BUFFER_MI / mi_per_col)
        nodes.update(
            (r, c)
            for r in range(row - reach_rows, row + reach_rows + 2)
            for c in range(col - reach_cols, col + reach_cols + 2)
            if math.hypot(_gap(r, row) * mi_per_row, _gap(c, col) * mi_per_col) <= BUFFER_MI
        )
        if len(nodes) > stop_above:
            break
    return nodes


def _gap(node: int, cell: int) -> int:
    """Lattice steps from a node to the near edge of a cell, 0 for the cell's own corners."""
    return max(0, cell - node, node - cell - 1)


def _grid(spacing: float, nodes: set[Index]) -> HeatmapGrid:
    return HeatmapGrid(
        spacing_deg=spacing,
        nodes=tuple(
            LatLon(lat=round(row * spacing, 6), lon=round(col * spacing, 6))
            for row, col in sorted(nodes)
        ),
    )
