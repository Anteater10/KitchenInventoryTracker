# backend/utils/expiration.py
from datetime import date, datetime
from typing import Optional, List, Dict, Any


def parse_iso_date(s: Optional[str]):
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).date()
    except Exception:
        return None


def days_left(
    expiration_date: Optional[str], today: Optional[date] = None
) -> Optional[int]:
    d = parse_iso_date(expiration_date)
    if not d:
        return None
    today = today or date.today()
    return (d - today).days


def expiration_weight(dleft: Optional[int]) -> float:
    # temporary weights (tune later)
    if dleft is None:
        return 0.5
    if dleft < 0:
        return 0.0
    if dleft <= 1:
        return 3.0
    if dleft <= 3:
        return 2.0
    if dleft <= 7:
        return 1.0
    return 0.5


def is_expiring_soon(
    expiration_date: Optional[str],
    threshold_days: int = 3,
    today: Optional[date] = None,
) -> bool:
    """Return True if the given ISO `expiration_date` is within `threshold_days` from `today`.

    - Items with no valid expiration return False.
    - Expired items (days left < 0) return False.
    - Items with 0 <= days_left <= threshold_days return True.
    """
    dleft = days_left(expiration_date, today)
    if dleft is None:
        return False
    return 0 <= dleft <= threshold_days


def list_expiring_items(
    inventory_items: List[Dict[str, Any]],
    threshold_days: int = 3,
    today: Optional[date] = None,
) -> List[Dict[str, Any]]:
    """Filter `inventory_items` and return those that are expiring soon.

    Each returned item will be augmented with a `days_left` integer field.
    Items without an expiration date or already expired are excluded.
    """
    out: List[Dict[str, Any]] = []
    for it in inventory_items:
        exp = it.get("expiration_date")
        dleft = days_left(exp, today)
        if dleft is None:
            continue
        if 0 <= dleft <= threshold_days:
            new = dict(it)
            new["days_left"] = dleft
            out.append(new)
    return out
