# backend/app/api - API route modules

from app.api.account import router as account_router
from app.api.auth import router as auth_router
from app.api.categories import router as categories_router
from app.api.households import router as households_router
from app.api.items import router as items_router
from app.api.recipes import router as recipes_router

__all__ = [
    "account_router",
    "auth_router",
    "categories_router",
    "households_router",
    "items_router",
    "recipes_router",
]
