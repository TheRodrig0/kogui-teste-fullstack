export type PerfilUsuario = 'LEITOR' | 'ESCRITOR' | 'BACKOFFICE'

export interface Usuario {
  IDUsuario: number
  Nome: string
  Email: string
  Login: string
  Perfil: PerfilUsuario
  Ativo: boolean
  CriadoEm: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  usuario: Usuario
}

export interface LoginRequest {
  Login: string
  Senha: string
}

export interface RegisterLeitorRequest {
  Nome: string
  Email: string
  Login: string
  Senha: string
}
