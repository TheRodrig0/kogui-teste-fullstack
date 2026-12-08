export interface ImagemLivro {
  IDImagemLivro: number
  Caminho: string
  Ordem: number
}

export interface AutorResumo {
  IDUsuario: number
  Nome: string
  Login: string
}

export interface Livro {
  IDLivro: number
  Nome: string
  Descricao: string
  Disponivel: boolean
  IDUsuario: number
  CriadoEm: string
  AtualizadoEm: string
  autor: AutorResumo
  imagens: ImagemLivro[]
}

export interface LivroListResponse {
  items: Livro[]
  total: number
  page: number
  size: number
}

export interface AutocompleteItem {
  tipo: 'livro' | 'autor'
  id: number
  valor: string
}

export interface AutocompleteResponse {
  sugestoes: AutocompleteItem[]
}

export interface LivroFiltroParams {
  nome?: string
  autor?: string
  page?: number
  size?: number
}

export interface ImagemLivroInput {
  Caminho: string
  Ordem: number
}

export interface LivroCreateRequest {
  Nome: string
  Descricao: string
  Disponivel: boolean
  Imagens: ImagemLivroInput[]
}

export type LivroUpdateRequest = LivroCreateRequest

export interface LivroVisibilidadeRequest {
  Disponivel: boolean
}

export interface UploadImagemResponse {
  Caminho: string
}
