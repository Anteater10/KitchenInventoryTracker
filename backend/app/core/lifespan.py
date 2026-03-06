import os
import logging
from contextlib import asynccontextmanager
from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from fastapi import FastAPI

from app.services.notifications import check_and_notify_expiring_items

logger = logging.getLogger(__name__)
scheduler = BackgroundScheduler()


def _env_truthy(value: Optional[str]) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on"}


def create_lifespan(get_scheduler):
    """
    Create lifespan context manager. Uses get_scheduler() at runtime so tests can patch
    the scheduler before the app runs.
    """

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        sched = get_scheduler()
        scheduler_disabled = _env_truthy(os.getenv("KIT_DISABLE_SCHEDULER"))
        if scheduler_disabled:
            logger.info("KIT_DISABLE_SCHEDULER is enabled; skipping scheduler startup.")
        else:
            logger.info("Starting notification scheduler...")
            sched.start()
            sched.add_job(
                check_and_notify_expiring_items,
                trigger=CronTrigger(hour=9, minute=0),
                id="daily_expiration_check",
                name="Check for expiring items daily",
                replace_existing=True,
            )
            logger.info("✅ Notification scheduler started. Daily checks scheduled for 9:00 AM.")
        yield
        if sched.running:
            logger.info("Shutting down notification scheduler...")
            sched.shutdown()
            logger.info("Notification scheduler stopped.")

    return lifespan
