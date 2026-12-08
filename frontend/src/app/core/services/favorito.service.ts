import { HttpClient, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { environment } from '../../../environments/environment'
import { LivroListResponse } from '../models/livro.model'

export interface FavoritoResponse {
  IDUsuario: number
  IDLivro: number
  CriadoEm: string
}

@Injectable({ providedIn: 'root' })
export class FavoritoService {
  private readonly http = inject(HttpClient)
  private readonly baseUrl = `${environment.apiUrl}/favoritos`

  listar(page = 1, size = 50): Observable<LivroListResponse> {
    const params = new HttpParams().set('page', String(page)).set('size', String(size))
    return this.http.get<LivroListResponse>(this.baseUrl, { params })
  }

  adicionar(idLivro: number): Observable<FavoritoResponse> {
    return this.http.post<FavoritoResponse>(`${this.baseUrl}/${idLivro}`, {})
  }

  remover(idLivro: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${idLivro}`)
  }
}
