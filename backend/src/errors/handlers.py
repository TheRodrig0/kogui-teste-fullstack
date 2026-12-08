import logging

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from src.errors.exceptions import AppError


def _error_payload(status_code: int, message: str, details: object | None = None) -> dict:
    payload: dict = {
        "status": status_code,
        "message": message,
    }
    
    if details is not None:
        payload["details"] = details
    return payload


def register_exception_handlers(app: FastAPI) -> None:
    """Registra handlers globais para padronizar todas as respostas de erro da API."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(exc.status_code, exc.message, exc.details),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        sanitized_errors = [
            {k: v for k, v in err.items() if k != "input"} if isinstance(err, dict) else err
            for err in jsonable_encoder(exc.errors())
        ]
        return JSONResponse(
            status_code=422,
            content=_error_payload(
                status_code=422,
                message="Dados de entrada inválidos.",
                details=sanitized_errors,
            ),
        )

    @app.exception_handler(IntegrityError)
    async def handle_integrity_error(_request: Request, _exc: IntegrityError) -> JSONResponse:
        return JSONResponse(
            status_code=400,
            content=_error_payload(
                status_code=400,
                message="Violação de integridade ou registro duplicado.",
            ),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(
                status_code=exc.status_code,
                message=str(exc.detail),
            ),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(_request: Request, exc: Exception) -> JSONResponse:
        logging.getLogger(__name__).exception("Erro interno inesperado", exc_info=exc)
        return JSONResponse(
            status_code=500,
            content=_error_payload(
                status_code=500,
                message="Erro interno inesperado.",
            ),
        )
