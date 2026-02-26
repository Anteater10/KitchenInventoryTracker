# backend/app/services/notifications.py
"""
Automated notification service for expiring inventory items.
Checks daily for items expiring soon and logs notifications.
"""

import os
import requests
from datetime import date, timedelta
from typing import List, Dict
import logging

logger = logging.getLogger(__name__)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")


def get_expiring_items(days_ahead: int = 7) -> List[Dict]:
    """
    Fetch all active inventory items expiring within the next N days.

    Args:
        days_ahead: Number of days to look ahead (default: 7)

    Returns:
        List of items with expiration dates within the threshold
    """
    if not SUPABASE_URL or not SUPABASE_KEY:
        logger.error("Missing SUPABASE_URL or SUPABASE_KEY environment variables")
        return []

    today = date.today()
    threshold_date = today + timedelta(days=days_ahead)

    # Query Supabase for items expiring between today and threshold_date
    # Using PostgreSQL date range query
    url = f"{SUPABASE_URL}/rest/v1/inventory_items"
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
    }

    # Filter: status=active AND expiration_date >= today AND expiration_date <= threshold_date
    params = {
        "status": "eq.active",
        "expiration_date": f"gte.{today.isoformat()}",
        "select": "id,household_id,display_name,expiration_date,canonical_name",
    }

    try:
        response = requests.get(url, headers=headers, params=params, timeout=10)

        if response.status_code != 200:
            logger.error(
                f"Failed to fetch expiring items: {response.status_code} - {response.text}"
            )
            return []

        items = response.json()

        # Filter items that expire within days_ahead (Supabase filter might not be exact)
        filtered_items = []
        for item in items:
            if not item.get("expiration_date"):
                continue

            try:
                exp_date = date.fromisoformat(item["expiration_date"])
                days_until_exp = (exp_date - today).days

                if 0 <= days_until_exp <= days_ahead:
                    filtered_items.append(
                        {
                            **item,
                            "days_until_expiration": days_until_exp,
                        }
                    )
            except (ValueError, TypeError) as e:
                logger.warning(
                    f"Invalid expiration_date for item {item.get('id')}: {e}"
                )
                continue

        return filtered_items

    except Exception as e:
        logger.error(f"Error fetching expiring items: {e}")
        return []


def check_and_notify_expiring_items():
    """
    Main function to check for expiring items and send notifications.
    This runs daily via the scheduler.
    """
    logger.info("Starting daily expiration check...")

    # Check items expiring in 7 days (early warning)
    items_7_days = get_expiring_items(days_ahead=7)

    # Check items expiring in 3 days (urgent)
    items_3_days = get_expiring_items(days_ahead=3)

    # Check items expiring today or already expired
    items_expired = get_expiring_items(days_ahead=0)

    # Group by household for better notification batching
    households_7_days = {}
    households_3_days = {}
    households_expired = {}

    for item in items_7_days:
        h_id = item["household_id"]
        if h_id not in households_7_days:
            households_7_days[h_id] = []
        households_7_days[h_id].append(item)

    for item in items_3_days:
        h_id = item["household_id"]
        if h_id not in households_3_days:
            households_3_days[h_id] = []
        households_3_days[h_id].append(item)

    for item in items_expired:
        h_id = item["household_id"]
        if h_id not in households_expired:
            households_expired[h_id] = []
        households_expired[h_id].append(item)

    # Log notifications (in production, you'd send push notifications here)
    total_notifications = 0

    for household_id, items in households_expired.items():
        logger.warning(
            f"⚠️  Household {household_id}: {len(items)} item(s) expired or expiring today: "
            f"{', '.join([i['display_name'] for i in items[:5]])}"
        )
        total_notifications += len(items)

    for household_id, items in households_3_days.items():
        logger.info(
            f"🔔 Household {household_id}: {len(items)} item(s) expiring in 3 days: "
            f"{', '.join([i['display_name'] for i in items[:5]])}"
        )
        total_notifications += len(items)

    for household_id, items in households_7_days.items():
        # Only log if not already in 3_days list
        if household_id not in households_3_days:
            logger.info(
                f"📅 Household {household_id}: {len(items)} item(s) expiring in 7 days: "
                f"{', '.join([i['display_name'] for i in items[:5]])}"
            )
            total_notifications += len(items)

    logger.info(
        f"✅ Expiration check complete. Found {total_notifications} items needing attention."
    )

    return {
        "expired": len(items_expired),
        "expiring_3_days": len(items_3_days),
        "expiring_7_days": len(items_7_days),
        "total": total_notifications,
    }
