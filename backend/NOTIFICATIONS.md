# Automated Notifications System

## Overview

The automated notification system checks for expiring inventory items daily and logs notifications. It runs as a background scheduler in your FastAPI application.

## How It Works

1. **Daily Scheduled Check**: Runs every day at 9:00 AM (configurable)
2. **Expiration Detection**: Checks for items expiring:
   - Today or already expired (urgent)
   - Within 3 days (high priority)
   - Within 7 days (early warning)
3. **Household Grouping**: Groups notifications by household for better organization
4. **Logging**: Currently logs to console/server logs (can be extended to push notifications)

## Setup

1. **Install dependencies**:
   ```bash
   cd backend
   pip install -r requirements.txt
   ```

2. **Environment Variables**: Make sure your `.env` file has:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`

3. **Start the server**: The scheduler starts automatically when the FastAPI app starts.

## API Endpoints

### Check Notification Status
```bash
GET /notifications/status
```
Returns the current status of the scheduler and scheduled jobs.

### Manually Trigger Check
```bash
POST /notifications/check
Authorization: Bearer <your_token>
```
Manually triggers a notification check (useful for testing).

## Customization

### Change Schedule Time
Edit `backend/app/main.py`:
```python
scheduler.add_job(
    check_and_notify_expiring_items,
    trigger=CronTrigger(hour=9, minute=0),  # Change hour/minute here
    ...
)
```

### Add Push Notifications
To send actual push notifications (e.g., via Expo Push Notifications or Firebase), modify `backend/app/services/notifications.py` in the `check_and_notify_expiring_items()` function to call your push notification service.

## Testing

1. **Check scheduler status**:
   ```bash
   curl http://localhost:8000/notifications/status
   ```

2. **Manually trigger check**:
   ```bash
   curl -X POST http://localhost:8000/notifications/check \
     -H "Authorization: Bearer <your_token>"
   ```

3. **View logs**: Check your server logs for notification messages.

## Notes

- The scheduler runs in the background and persists across requests
- Notifications are currently logged to console (extend for push notifications)
- The system groups items by household for efficient notification batching
- Items are filtered to only include active items with valid expiration dates
