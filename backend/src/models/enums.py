from enum import Enum


class PerfilUsuario(str, Enum):
    """Perfis de acesso da plataforma conforme o modelo UML."""

    LEITOR = "LEITOR"
    ESCRITOR = "ESCRITOR"
    BACKOFFICE = "BACKOFFICE"
