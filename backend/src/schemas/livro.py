from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ImagemLivroInput(BaseModel):
    """Imagem enviada na criação ou edição de um livro."""

    model_config = ConfigDict(str_strip_whitespace=True)

    Caminho: str = Field(
        ...,
        min_length=1,
        max_length=500,
        pattern=r"^/uploads/[a-zA-Z0-9_-][a-zA-Z0-9._-]*$",
    )
    Ordem: int = Field(..., ge=1)


class ImagemLivroResponse(BaseModel):
    """Imagem retornada pela API."""

    model_config = ConfigDict(from_attributes=True)

    IDImagemLivro: int
    Caminho: str
    Ordem: int


class AutorResumoResponse(BaseModel):
    """Resumo do escritor autor do livro."""

    model_config = ConfigDict(from_attributes=True)

    IDUsuario: int
    Nome: str
    Login: str


class _LivroBase(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    Nome: str = Field(..., min_length=1, max_length=200)
    Descricao: str = Field(..., min_length=1, max_length=5000)
    Disponivel: bool = True
    Imagens: list[ImagemLivroInput] = Field(..., min_length=3, max_length=5)

    @field_validator("Imagens")
    @classmethod
    def validar_imagens(cls, value: list[ImagemLivroInput]) -> list[ImagemLivroInput]:
        ordens = [img.Ordem for img in value]

        if len(ordens) != len(set(ordens)):
            raise ValueError("A ordem das imagens não pode ter valores duplicados.")
        
        caminhos = [img.Caminho for img in value]
        if len(caminhos) != len(set(caminhos)):
            raise ValueError("Os caminhos das imagens não podem ser repetidos.")
        
        return value


class LivroCreateRequest(_LivroBase):
    """Payload para criação de livro."""


class LivroUpdateRequest(_LivroBase):
    """Payload para edição completa de livro."""


class LivroVisibilidadeRequest(BaseModel):
    """Payload para alternar apenas a visibilidade do livro."""

    Disponivel: bool


class LivroResponse(BaseModel):
    """Dados completos de um livro com autor e imagens."""

    model_config = ConfigDict(from_attributes=True)

    IDLivro: int
    Nome: str
    Descricao: str
    Disponivel: bool
    IDUsuario: int
    CriadoEm: datetime
    AtualizadoEm: datetime
    autor: AutorResumoResponse
    imagens: list[ImagemLivroResponse]


class LivroListResponse(BaseModel):
    """Listagem paginada de livros."""

    items: list[LivroResponse]
    total: int
    page: int
    size: int


class AutocompleteItem(BaseModel):
    """Sugestão individual do campo de busca com autocomplete."""

    tipo: Literal["livro", "autor"]
    id: int
    valor: str


class AutocompleteResponse(BaseModel):
    """Lista de sugestões retornadas pelo autocomplete."""

    sugestoes: list[AutocompleteItem]
