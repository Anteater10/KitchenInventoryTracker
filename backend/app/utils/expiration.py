# backend/utils/expiration.py
from datetime import date, datetime
from typing import Optional

def parse_iso_date(s: Optional[str]):
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).date()
    except Exception:
        return None

def days_left(expiration_date: Optional[str], today: Optional[date] = None) -> Optional[int]:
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