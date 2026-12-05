from fastapi import APIRouter

from app.api.v1.endpoints import (
    assets,
    auth,
    bank_accounts,
    contacts,
    entities,
    exchange_rates,
    expense_import,
    expenses,
    incomes,
    libro_registro,
    reports,
)

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(entities.router, prefix="/entities", tags=["entities"])
api_router.include_router(exchange_rates.router, prefix="/exchange-rates", tags=["exchange-rates"])
api_router.include_router(incomes.router, prefix="/entities/{entity_id}/incomes", tags=["incomes"])
# Before the expenses router, so `/import-pdf` is never read as an `/{expense_id}`.
api_router.include_router(expense_import.router, prefix="/entities/{entity_id}/expenses", tags=["expenses"])
api_router.include_router(expenses.router, prefix="/entities/{entity_id}/expenses", tags=["expenses"])
api_router.include_router(contacts.router, prefix="/entities/{entity_id}/contacts", tags=["contacts"])
api_router.include_router(
    bank_accounts.router, prefix="/entities/{entity_id}/bank-accounts", tags=["bank-accounts"]
)
api_router.include_router(assets.router, prefix="/entities/{entity_id}/assets", tags=["assets"])
api_router.include_router(reports.router, prefix="/entities/{entity_id}/reports", tags=["reports"])
api_router.include_router(
    libro_registro.router, prefix="/entities/{entity_id}/libro-registro", tags=["libro-registro"]
)
