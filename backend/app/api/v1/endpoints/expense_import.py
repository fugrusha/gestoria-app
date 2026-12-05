from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_owned_entity
from app.core.expense_pdf import MAX_BYTES, ExpensePdfErrorCode
from app.database import get_db
from app.models.entity import LegalEntity
from app.schemas.expense_import import ExpenseDraft, ExpenseImportRejected
from app.services.expense_pdf.draft import build_draft
from app.services.expense_pdf.reader import ExpensePdfError, extract_text

router = APIRouter()


def _refusal(status_code: int, code: ExpensePdfErrorCode, message: str) -> HTTPException:
    return HTTPException(status_code, detail={"code": code.value, "message": message})


@router.post(
    "/import-pdf",
    response_model=ExpenseDraft,
    responses={
        413: {"model": ExpenseImportRejected, "description": "The file is over 5 MiB"},
        422: {
            "model": ExpenseImportRejected,
            "description": "Not a PDF, too many pages, no readable text, or encrypted/damaged",
        },
    },
)
def import_expense_pdf(
    file: UploadFile,
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> ExpenseDraft:
    """Reads a PDF into an unsaved gasto draft.

    Stateless and local: the file is read in memory, no other service is called, nothing is stored and nothing the
    document says is logged. A plain `def`, so a slow PDF runs in the thread pool."""
    # One byte more than the limit is enough to know the file is over it, without reading all of a huge upload.
    content = file.file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise _refusal(status.HTTP_413_CONTENT_TOO_LARGE, ExpensePdfErrorCode.TOO_LARGE, "The file is too large (5 MiB at most)")
    try:
        text = extract_text(content)
    except ExpensePdfError as error:
        raise _refusal(status.HTTP_422_UNPROCESSABLE_CONTENT, error.code, error.message) from None
    return build_draft(db, entity, text)
