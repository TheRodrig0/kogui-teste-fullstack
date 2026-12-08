from pydantic import BaseModel, ConfigDict, Field, field_validator

from src.schemas.auth import UsuarioResponse, validate_email_address, validate_password_bytes


class CreateEscritorRequest(BaseModel):
    """Dados enviados pelo BackOffice para cadastrar um escritor."""

    model_config = ConfigDict(str_strip_whitespace=True)

    Nome: str = Field(..., min_length=2, max_length=150)
    Email: str = Field(..., examples=["escritor@email.com"])
    Login: str = Field(..., min_length=3, max_length=80)
    Senha: str = Field(..., min_length=6, max_length=72)

    @field_validator("Email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return validate_email_address(value)

    @field_validator("Senha")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        return validate_password_bytes(value)


class EscritorStatusRequest(BaseModel):
    """Dados para ativar ou desativar um escritor."""

    Ativo: bool


class UsuarioListResponse(BaseModel):
    """Listagem paginada de usuários."""

    items: list[UsuarioResponse]
    total: int
    page: int
    size: int
