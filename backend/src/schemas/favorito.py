from datetime import datetime

from pydantic import BaseModel, ConfigDict


class FavoritoResponse(BaseModel):
    """Associação de favorito conforme entidade Favorito do UML."""

    model_config = ConfigDict(from_attributes=True)

    IDUsuario: int
    IDLivro: int
    CriadoEm: datetime
