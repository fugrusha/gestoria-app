from fastapi import APIRouter

from app.api.v1.endpoints import assets, auth, contacts, entities, expenses, incomes, reports

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(entities.router, prefix="/entities", tags=["entities"])
api_router.include_router(incomes.router, prefix="/entities/{entity_id}/incomes", tags=["incomes"])
api_router.include_router(expenses.router, prefix="/entities/{entity_id}/expenses", tags=["expenses"])
api_router.include_router(contacts.router, prefix="/entities/{entity_id}/contacts", tags=["contacts"])
api_router.include_router(assets.router, prefix="/entities/{entity_id}/assets", tags=["assets"])
api_router.include_router(reports.router, prefix="/entities/{entity_id}/reports", tags=["reports"])
