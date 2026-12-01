"""Pure calendar recurrence calculations for fixed monthly/yearly schedules."""
from calendar import monthrange
from datetime import date, datetime, timedelta


def fixed_schedule(now, config, created, completed_token=None):
    """Return (due, occurrence token) without shifting after late completion.

    Each occurrence is identified by its scheduled local datetime. Days beyond
    the end of a month are clamped to the last day.
    """
    kind = config["trigger_type"]
    if kind not in ("monthly", "yearly"):
        raise ValueError("Unsupported schedule")
    interval = int(config.get("schedule_interval", 1))
    if not 1 <= interval <= 120:
        raise ValueError("Schedule interval must be between 1 and 120")
    day = int(config.get("month_day", 1))
    hour, minute = 0, 0
    if kind == "monthly":
        if not 1 <= day <= 31:
            raise ValueError("Invalid day of month")
        origin = 2000 * 12
        current = now.year * 12 + now.month - 1
        period = origin + ((current - origin) // interval) * interval

        def occurrence(p):
            year, month0 = divmod(p, 12)
            month = month0 + 1
            return now.replace(year=year, month=month,
                               day=min(day, monthrange(year, month)[1]),
                               hour=hour, minute=minute, second=0, microsecond=0)
    else:
        month = int(config.get("year_month", 1))
        if not 1 <= month <= 12 or not 1 <= day <= 31:
            raise ValueError("Invalid annual date")
        origin = 2000
        period = origin + ((now.year - origin) // interval) * interval

        def occurrence(p):
            return now.replace(year=p, month=month,
                               day=min(day, monthrange(p, month)[1]),
                               hour=hour, minute=minute, second=0, microsecond=0)

    slot = occurrence(period)
    if slot > now:
        period -= interval
        slot = occurrence(period)
    # Early completion may satisfy the NEXT slot. Skip that occurrence.
    completed_at = None
    if completed_token and completed_token.startswith(f"{kind}:"):
        try:
            completed_at = datetime.fromisoformat(completed_token[len(kind) + 1:])
            if completed_at.tzinfo is None:
                completed_at = completed_at.replace(tzinfo=now.tzinfo)
        except ValueError:
            pass
    if completed_at is not None and completed_at >= slot:
        while slot <= completed_at:
            period += interval
            slot = occurrence(period)
    token = f"{kind}:{slot.isoformat()}"
    if (completed_token == token or
            (created is not None and created.date() > slot.date() and completed_token is None)):
        slot = occurrence(period + interval)
        token = f"{kind}:{slot.isoformat()}"
    return slot, token


def ordinal_weekday(year, month, weekday, ordinal):
    """Return the day number of a first–fourth or last weekday."""
    if not 0 <= weekday <= 6:
        raise ValueError("Invalid weekday")
    if ordinal == "last":
        last = monthrange(year, month)[1]
        return last - (date(year, month, last).weekday() - weekday) % 7
    index = ("first", "second", "third", "fourth").index(ordinal)
    return 1 + (weekday - date(year, month, 1).weekday()) % 7 + 7 * index


def monthly_weekday_schedule(now, config, created, completed_token=None):
    """Return an occurrence with a stable calendar-based token."""
    kind = "monthly_weekday"
    weekday = int(config["month_weekday"])
    ordinal = config["month_ordinal"]

    def occurrence(period):
        year, month0 = divmod(period, 12)
        month = month0 + 1
        return now.replace(year=year, month=month,
                           day=ordinal_weekday(year, month, weekday, ordinal),
                           hour=0, minute=0, second=0, microsecond=0)

    period = now.year * 12 + now.month - 1
    slot = occurrence(period)
    if slot > now:
        period -= 1
        slot = occurrence(period)
    completed = None
    if isinstance(completed_token, str) and completed_token.startswith(kind + ":"):
        try:
            completed = datetime.fromisoformat(completed_token[len(kind) + 1:])
            if completed.tzinfo is None:
                completed = completed.replace(tzinfo=now.tzinfo)
        except ValueError:
            pass
    if completed is not None and completed >= slot:
        period = completed.year * 12 + completed.month - 1
        slot = occurrence(period)
        if slot <= completed:
            period += 1
            slot = occurrence(period)
    elif completed is None and created is not None and created.date() > slot.date():
        slot = occurrence(period + 1)
    return slot, f"{kind}:{slot.isoformat()}"


def multiweek_schedule(now, config, created, completed_token=None):
    """Use the explicit first occurrence as the phase of a multi-week cycle."""
    interval = int(config["week_interval"])
    if not 1 <= interval <= 120:
        raise ValueError("Invalid weekly interval")
    first = date.fromisoformat(config["week_first_date"])
    if first.weekday() != int(config["weekday"]):
        raise ValueError("First occurrence must match weekday")
    step = timedelta(weeks=interval)
    # Local calendar dates preserve weekday and midnight across DST.
    days = (now.date() - first).days
    day = first + max(0, days // step.days) * step
    completed = None
    if isinstance(completed_token, str) and completed_token.startswith("weekly:"):
        try:
            completed = datetime.fromisoformat(completed_token[7:]).date()
        except ValueError:
            pass
    if completed is not None and completed >= day:
        day = first + (((completed - first).days // step.days) + 1) * step
    elif completed is None and created is not None and day < created.date():
        # Newly created/edited tasks do not inherit past occurrences.
        day += ((created.date() - day).days + step.days - 1) // step.days * step
    slot = now.replace(year=day.year, month=day.month, day=day.day,
                       hour=0, minute=0, second=0, microsecond=0)
    return slot, f"weekly:{slot.isoformat()}"
