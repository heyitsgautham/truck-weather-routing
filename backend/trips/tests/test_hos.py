import pytest

from trips.domain.hos import Stop, StopKind, drive_s_at, elapsed_s, stops_before

HOUR = 3600.0
BREAK = 0.5 * HOUR
OFF_DUTY = 10 * HOUR


@pytest.mark.parametrize(
    ("drive_h", "elapsed_h"),
    [
        (0, 0),
        (5, 5),
        (8, 8),
        (8.25, 8.75),
        (11, 11.5),
        (12, 22.5),
        (19, 29.5),
        (19.5, 30.5),
        (22, 33),
        (23, 44),
    ],
)
def test_elapsed_time_adds_a_break_after_8h_and_a_rest_after_11h(
    drive_h: float, elapsed_h: float
) -> None:
    assert elapsed_s(drive_h * HOUR) == pytest.approx(elapsed_h * HOUR)


@pytest.mark.parametrize(
    ("elapsed_h", "drive_h"),
    [
        (0, 0),
        (8.25, 8),
        (8.75, 8.25),
        (15, 11),
        (21.5, 11),
        (22.5, 12),
    ],
)
def test_driving_time_stands_still_during_stops(elapsed_h: float, drive_h: float) -> None:
    assert drive_s_at(elapsed_h * HOUR) == pytest.approx(drive_h * HOUR)


@pytest.mark.parametrize("drive_h", [0, 3, 8, 8.01, 10.99, 11, 11.01, 19, 25.5, 40])
def test_drive_s_at_inverts_elapsed_s(drive_h: float) -> None:
    assert drive_s_at(elapsed_s(drive_h * HOUR)) == pytest.approx(drive_h * HOUR)


def test_no_stop_is_needed_when_the_trip_ends_exactly_at_a_limit() -> None:
    assert stops_before(8 * HOUR) == []
    assert stops_before(11 * HOUR) == [Stop(StopKind.BREAK, drive_s=8 * HOUR, duration_s=BREAK)]


def test_stops_repeat_every_shift() -> None:
    assert stops_before(30 * HOUR) == [
        Stop(StopKind.BREAK, drive_s=8 * HOUR, duration_s=BREAK),
        Stop(StopKind.OFF_DUTY, drive_s=11 * HOUR, duration_s=OFF_DUTY),
        Stop(StopKind.BREAK, drive_s=19 * HOUR, duration_s=BREAK),
        Stop(StopKind.OFF_DUTY, drive_s=22 * HOUR, duration_s=OFF_DUTY),
    ]
