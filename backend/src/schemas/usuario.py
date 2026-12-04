from pydantic import BaseModel, Field, field_validator

from src.schemas.auth import EMAIL_REGEX, StrippedStr, validate_password_bytes


class CreateEscritorRequest(BaseModel):
    """Dados enviados pelo BackOffice para cadastrar um escritor."""

    Nome: StrippedStr = Field(..., min_length=2, max_length=150)
    Email: StrippedStr = Field(..., max_length=255, pattern=EMAIL_REGEX, examples=["escritor@email.com"])
    Login: StrippedStr = Field(..., min_length=3, max_length=80)
    Senha: str = Field(..., min_length=6, max_length=72)

    @field_validator("Senha")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        return validate_password_bytes(value)
