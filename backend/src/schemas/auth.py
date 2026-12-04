from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from src.models.enums import PerfilUsuario

EMAIL_REGEX = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
StrippedStr = Annotated[str, StringConstraints(strip_whitespace=True)]


def validate_password_bytes(value: str) -> str:
    """Garante o limite de 72 bytes UTF-8 exigido pelo bcrypt."""
    if len(value.encode("utf-8")) > 72:
        raise ValueError("A senha não pode ultrapassar 72 bytes.")
    return value


class RegisterLeitorRequest(BaseModel):
    """Dados para autocadastro de usuário com perfil LEITOR."""

    Nome: StrippedStr = Field(..., min_length=2, max_length=150)
    Email: StrippedStr = Field(..., max_length=255, pattern=EMAIL_REGEX, examples=["leitor@email.com"])
    Login: StrippedStr = Field(..., min_length=3, max_length=80)
    Senha: str = Field(..., min_length=6, max_length=72)

    @field_validator("Senha")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        return validate_password_bytes(value)


class LoginRequest(BaseModel):
    """Credenciais para autenticação."""

    Login: StrippedStr = Field(..., min_length=1, max_length=80)
    Senha: str = Field(..., min_length=1, max_length=72)


class UsuarioResponse(BaseModel):
    """Dados públicos do usuário (nunca expõe SenhaHash)."""

    model_config = ConfigDict(from_attributes=True)

    IDUsuario: int
    Nome: str
    Email: str
    Login: str
    Perfil: PerfilUsuario
    Ativo: bool
    CriadoEm: datetime


class TokenResponse(BaseModel):
    """Resposta padrão de login com JWT."""

    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioResponse
