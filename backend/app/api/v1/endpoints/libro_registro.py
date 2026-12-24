from urllib.parse import quote

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import get_owned_entity
from app.core.libro_registro import MAX_FILE_BYTES
from app.database import get_db
from app.models.entity import LegalEntity
from app.schemas.libro_registro import LibroRegistroBlocked, LibroRegistroPreview
from app.schemas.libro_registro_import import LibroImportRejected, LibroImportReport
from app.services.libro_registro import build_preview, load_libro_registro
from app.services.libro_registro_import import FileTooLarge as ImportFileTooLarge
from app.services.libro_registro_import import NotALibroWorkbook
from app.services.libro_registro_import_ledger import run_import
from app.services.libro_registro_workbook import FileTooLarge, build_workbook, file_name
from app.services.reports import compute_modelo_130

router = APIRouter()

XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("", response_model=LibroRegistroPreview)
def get_preview(
    year: int = Query(...),
    quarter: int = Query(..., ge=1, le=4),
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> LibroRegistroPreview:
    """What the file for the year to date through `quarter` would hold and what keeps it from being built."""
    book = load_libro_registro(db, entity, year, quarter)
    return build_preview(book, compute_modelo_130(db, entity.id, year, quarter))


@router.get(
    "/file",
    response_class=Response,
    responses={
        200: {"content": {XLSX_MEDIA_TYPE: {}}, "description": "The libro registro workbook"},
        409: {"model": LibroRegistroBlocked, "description": "Something cannot be placed; see `revisar`"},
        413: {"description": "The workbook would exceed AEAT's 4 MB import limit"},
    },
)
def get_file(
    year: int = Query(...),
    quarter: int = Query(..., ge=1, le=4),
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
) -> Response:
    book = load_libro_registro(db, entity, year, quarter)
    if not book.ready:
        blocked = LibroRegistroBlocked(
            detail="The libro registro cannot be produced until every entry can be placed", revisar=book.review
        )
        return JSONResponse(blocked.model_dump(mode="json"), status_code=status.HTTP_409_CONFLICT)

    try:
        content = build_workbook(book)
    except FileTooLarge:
        raise HTTPException(
            status.HTTP_413_CONTENT_TOO_LARGE, "The file is too large for AEAT's import (4 MB at most)"
        ) from None

    name = file_name(entity, year)
    # RFC 6266: the plain `filename` is an ASCII fallback, `filename*` carries the real name.
    fallback = name.encode("ascii", "replace").decode().replace("?", "_")
    disposition = f"attachment; filename=\"{fallback}\"; filename*=UTF-8''{quote(name)}"
    return Response(content, media_type=XLSX_MEDIA_TYPE, headers={"Content-Disposition": disposition})


@router.post(
    "/import",
    response_model=LibroImportReport,
    responses={
        409: {"model": LibroImportReport, "description": "A real run while the report holds an error: nothing was saved"},
        413: {"model": LibroImportRejected, "description": "The file is over 4 MB"},
        422: {"model": LibroImportRejected, "description": "The file is not a libro registro workbook"},
    },
)
def import_libro_registro(
    file: UploadFile,
    dry_run: bool = Query(True, description="Report what would be saved and save nothing"),
    entity: LegalEntity = Depends(get_owned_entity),
    db: Session = Depends(get_db),
):
    """Reads a libro registro `.xlsx` (ContaSimple's export) into the entity's incomes and gastos.

    Stateless: the dry run and the real run each read the whole file and compute the same report; only the real run
    saves, and only when the report holds no error. Rows already in the ledger are skipped, never changed."""
    # One byte more than the limit is enough to know the file is over it, without reading all of a huge upload.
    content = file.file.read(MAX_FILE_BYTES + 1)
    try:
        report = run_import(db, entity, content, file.filename, dry_run)
    except ImportFileTooLarge:
        rejected = LibroImportRejected(reason="file_too_large", detail="The file is too large (4 MB at most)")
        return JSONResponse(rejected.model_dump(mode="json"), status_code=status.HTTP_413_CONTENT_TOO_LARGE)
    except NotALibroWorkbook as error:
        rejected = LibroImportRejected(reason="not_a_libro_workbook", detail=str(error))
        return JSONResponse(rejected.model_dump(mode="json"), status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)

    if not dry_run and report.errors:
        return JSONResponse(report.model_dump(mode="json"), status_code=status.HTTP_409_CONFLICT)
    return report
