"""Maintenance progress is a read-only projection of the recurrence."""
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "cycle_progress", Path(__file__).resolve().parents[1] /
    "custom_components/household_tasks/cycle_progress.py"
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
cycle_start_date = module.cycle_start_date


def test_completion_and_weekly():
    assert cycle_start_date({"trigger_type": "completion", "interval_days": 7},
                            "2027-01-04T00:00:00+00:00") == "2026-12-28"
    assert cycle_start_date({"trigger_type": "weekly"}, "2026-11-30") == "2026-11-23"


def test_monthly_clamp_and_yearly_leap():
    assert cycle_start_date({"trigger_type": "monthly", "month_day": 31},
                            "2027-02-28") == "2027-01-31"
    assert cycle_start_date({"trigger_type": "monthly", "month_day": 31,
                             "schedule_interval": 2}, "2027-03-31") == "2027-01-31"
    assert cycle_start_date({"trigger_type": "yearly", "month_day": 29},
                            "2025-02-28") == "2024-02-29"


def test_unknown_or_invalid():
    assert cycle_start_date({"trigger_type": "numeric"}, "2026-11-30") is None
    assert cycle_start_date({"trigger_type": "weekly"}, None) is None
    assert cycle_start_date({"trigger_type": "weekly"}, "bad") is None
    assert cycle_start_date({"trigger_type": "completion", "interval_days": 0},
                            "2026-11-30") is None


def test_multiweek_and_monthly_weekday():
    assert cycle_start_date({"trigger_type": "weekly", "week_interval": 3},
                            "2026-12-28") == "2026-12-07"
    assert cycle_start_date({"trigger_type": "monthly_weekday",
                             "month_weekday": 0, "month_ordinal": "first"},
                            "2027-01-04") == "2026-12-07"
    assert cycle_start_date({"trigger_type": "monthly_weekday",
                             "month_weekday": 4, "month_ordinal": "last"},
                            "2027-01-29") == "2026-12-25"
