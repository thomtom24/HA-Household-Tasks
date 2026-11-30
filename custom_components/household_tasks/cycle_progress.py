"""Read-only nominal maintenance cycle boundaries for the progress card."""
from calendar import monthrange
from datetime import date, timedelta


def cycle_start_date(config, due):
    """Return the previous nominal recurrence boundary as an ISO local date.

    Event-driven tasks have no inherent cycle. Fixed schedules retain their
    calendar cadence even if completed early or late. Never change scheduling.
    """
    if not isinstance(due, str):
        return None
    try:
        end = date.fromisoformat(due[:10])
        kind = config.get("trigger_type")
        if kind == "completion":
            interval = int(config["interval_days"])
            if interval < 1:
                return None
            start = end - timedelta(days=interval)
        elif kind == "weekly":
            start = end - timedelta(days=7)
        elif kind in ("monthly", "yearly"):
            interval = int(config.get("schedule_interval", 1))
            if interval < 1:
                return None
            months = interval * (12 if kind == "yearly" else 1)
            year, month0 = divmod(end.year * 12 + end.month - 1 - months, 12)
            month = month0 + 1
            day = int(config.get("month_day", 1))
            start = date(year, month, min(day, monthrange(year, month)[1]))
        else:
            return None
        return start.isoformat() if start < end else None
    except (KeyError, ValueError, TypeError, OverflowError):
        return None
