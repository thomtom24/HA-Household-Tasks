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
            interval = int(config.get("week_interval", 1))
            if not 1 <= interval <= 120:
                return None
            start = end - timedelta(weeks=interval)
        elif kind == "monthly_weekday":
            year, month0 = divmod(end.year * 12 + end.month - 2, 12)
            month = month0 + 1
            weekday = int(config["month_weekday"])
            ordinal = config["month_ordinal"]
            if not 0 <= weekday <= 6:
                return None
            if ordinal == "last":
                last = monthrange(year, month)[1]
                day = last - (date(year, month, last).weekday() - weekday) % 7
            else:
                index = ("first", "second", "third", "fourth").index(ordinal)
                day = 1 + (weekday - date(year, month, 1).weekday()) % 7 + 7 * index
            start = date(year, month, day)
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
