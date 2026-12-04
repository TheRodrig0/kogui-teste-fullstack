class AppError(Exception):
    """Exceção base de domínio para respostas de erro padronizadas."""

    def __init__(self, status_code: int, message: str, details: object | None = None) -> None:
        self.status_code = status_code
        self.message = message
        self.details = details
        super().__init__(message)


class BadRequestError(AppError):
    def __init__(self, message: str, details: object | None = None) -> None:
        super().__init__(status_code=400, message=message, details=details)


class UnauthorizedError(AppError):
    def __init__(self, message: str = "Não autenticado.") -> None:
        super().__init__(status_code=401, message=message)


class ForbiddenError(AppError):
    def __init__(self, message: str = "Acesso negado para este perfil.") -> None:
        super().__init__(status_code=403, message=message)


class NotFoundError(AppError):
    def __init__(self, message: str = "Recurso não encontrado.") -> None:
        super().__init__(status_code=404, message=message)
