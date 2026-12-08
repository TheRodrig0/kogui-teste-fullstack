import { HttpClient, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { environment } from '../../../environments/environment'
import {
  AutocompleteResponse,
  Livro,
  LivroCreateRequest,
  LivroFiltroParams,
  LivroListResponse,
  LivroUpdateRequest,
  UploadImagemResponse,
} from '../models/livro.model'

@Injectable({ providedIn: 'root' })
export class LivroService {
  private readonly http = inject(HttpClient)
  private readonly baseUrl = environment.apiUrl

  listarPublicos(filtros: LivroFiltroParams = {}): Observable<LivroListResponse> {
    let params = new HttpParams()
      .set('page', String(filtros.page ?? 1))
      .set('size', String(filtros.size ?? 8))

    if (filtros.nome?.trim()) {
      params = params.set('nome', filtros.nome.trim())
    }
    if (filtros.autor?.trim()) {
      params = params.set('autor', filtros.autor.trim())
    }

    return this.http.get<LivroListResponse>(`${this.baseUrl}/livros`, { params })
  }

  autocomplete(q: string, limit = 8, tipo?: 'livro' | 'autor'): Observable<AutocompleteResponse> {
    let params = new HttpParams().set('q', q.trim()).set('limit', String(limit))
    if (tipo) {
      params = params.set('tipo', tipo)
    }
    return this.http.get<AutocompleteResponse>(`${this.baseUrl}/livros/autocomplete`, { params })
  }

  obterDetalhe(idLivro: number): Observable<Livro> {
    return this.http.get<Livro>(`${this.baseUrl}/livros/${idLivro}`)
  }

  listarMeusLivros(page = 1, size = 12): Observable<LivroListResponse> {
    const params = new HttpParams().set('page', String(page)).set('size', String(size))
    return this.http.get<LivroListResponse>(`${this.baseUrl}/escritor/livros`, { params })
  }

  criar(payload: LivroCreateRequest): Observable<Livro> {
    return this.http.post<Livro>(`${this.baseUrl}/livros`, payload)
  }

  atualizar(idLivro: number, payload: LivroUpdateRequest): Observable<Livro> {
    return this.http.put<Livro>(`${this.baseUrl}/livros/${idLivro}`, payload)
  }

  alterarVisibilidade(idLivro: number, disponivel: boolean): Observable<Livro> {
    return this.http.patch<Livro>(`${this.baseUrl}/livros/${idLivro}/visibilidade`, {
      Disponivel: disponivel,
    })
  }

  uploadImagem(arquivo: File): Observable<UploadImagemResponse> {
    const formData = new FormData()
    formData.append('arquivo', arquivo)
    return this.http.post<UploadImagemResponse>(`${this.baseUrl}/imagens`, formData)
  }

  resolveImageUrl(caminho: string): string {
    if (!caminho) return ''
    if (caminho.startsWith('http://') || caminho.startsWith('https://')) {
      return caminho
    }
    if (this.baseUrl.startsWith('http')) {
      return `${this.baseUrl}${caminho}`
    }
    return caminho
  }
}
