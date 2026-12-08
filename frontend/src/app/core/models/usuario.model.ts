import { Usuario } from './auth.model'

export interface CreateEscritorRequest {
  Nome: string
  Email: string
  Login: string
  Senha: string
}

export interface UsuarioListResponse {
  items: Usuario[]
  total: number
  page: number
  size: number
}
