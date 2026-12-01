"""Regression tests for fixed weekly intervals and ordinal weekdays."""
import importlib.util
from datetime import datetime, timezone
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "scheduling", Path(__file__).resolve().parents[1] /
    "custom_components/household_tasks/scheduling.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def dt(day):
    return datetime.fromisoformat(day).replace(tzinfo=timezone.utc)


def test_multiweek_future_anchor_and_completion():
    c = {"weekday": 0, "week_interval": 2, "week_first_date": "2026-12-07"}
    due, token = module.multiweek_schedule(dt("2026-12-01"), c, None)
    assert due == dt("2026-12-07")
    assert module.multiweek_schedule(dt("2026-12-05"), c, None, token)[0] == dt("2026-12-21")
    assert module.multiweek_schedule(dt("2026-12-09"), c, None, token)[0] == dt("2026-12-21")
    assert module.multiweek_schedule(dt("2026-12-22"), c, None, token)[0] == dt("2026-12-21")


def test_multiweek_creation_and_three_week_cadence():
    c = {"weekday": 0, "week_interval": 3, "week_first_date": "2026-12-07"}
    assert module.multiweek_schedule(dt("2026-12-15"), c, dt("2026-12-15"))[0] == dt("2026-12-28")
    assert module.multiweek_schedule(dt("2027-01-20"), c, None)[0] == dt("2027-01-18")


def test_monthly_weekdays():
    c = {"month_weekday": 0, "month_ordinal": "first"}
    due, token = module.monthly_weekday_schedule(dt("2026-12-01"), c, dt("2026-12-01"))
    assert due == dt("2026-12-07")
    assert module.monthly_weekday_schedule(dt("2026-12-03"), c, None, token)[0] == dt("2027-01-04")
    assert module.monthly_weekday_schedule(dt("2026-12-08"), c, None, token)[0] == dt("2027-01-04")
    assert module.ordinal_weekday(2027, 2, 0, "fourth") == 22
    assert module.ordinal_weekday(2027, 2, 0, "last") == 22
    assert module.ordinal_weekday(2027, 3, 0, "last") == 29
    assert module.ordinal_weekday(2027, 1, 4, "last") == 29


def test_single_week_explicit_anchor_and_same_day_creation():
    c = {"weekday": 0, "week_interval": 1, "week_first_date": "2026-12-07"}
    assert module.multiweek_schedule(dt("2026-12-01"), c, None)[0] == dt("2026-12-07")
    due, token = module.multiweek_schedule(dt("2026-12-07T14:00"), c, dt("2026-12-07T13:00"))
    assert due == dt("2026-12-07")
    assert module.multiweek_schedule(dt("2026-12-07T15:00"), c, None, token)[0] == dt("2026-12-14")


def test_ordinal_weekday_same_day_creation():
    c = {"month_weekday": 0, "month_ordinal": "first"}
    assert module.monthly_weekday_schedule(dt("2026-12-07T14:00"), c, dt("2026-12-07T13:00"))[0] == dt("2026-12-07")


def test_legacy_naive_fixed_schedule_tokens():
    for kind, expected in (("monthly", "2027-01-07"), ("yearly", "2027-12-07")):
        c = {"trigger_type": kind, "month_day": 7, "year_month": 12}
        due, _ = module.fixed_schedule(dt("2026-12-07T14:00"), c, None, kind + ":2026-12-07T00:00:00")
        assert due == dt(expected)
