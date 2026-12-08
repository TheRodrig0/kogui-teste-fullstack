import { HttpClient, HttpParams } from '@angular/common/http'
import { Injectable, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { environment } from '../../../environments/environment'
import { Usuario } from '../models/auth.model'
import { LivroListResponse } from '../models/livro.model'
import { CreateEscritorRequest, UsuarioListResponse } from '../models/usuario.model'

@Injectable({ providedIn: 'root' })
export class BackofficeService {
  private readonly http = inject(HttpClient)
  private readonly baseUrl = `${environment.apiUrl}/backoffice`

  listarEscritores(page = 1, size = 12): Observable<UsuarioListResponse> {
    const params = new HttpParams().set('page', String(page)).set('size', String(size))
    return this.http.get<UsuarioListResponse>(`${this.baseUrl}/escritores`, { params })
  }

  criarEscritor(payload: CreateEscritorRequest): Observable<Usuario> {
    return this.http.post<Usuario>(`${this.baseUrl}/escritores`, payload)
  }

  alterarStatusEscritor(idUsuario: number, ativo: boolean): Observable<Usuario> {
    return this.http.patch<Usuario>(`${this.baseUrl}/escritores/${idUsuario}/status`, {
      Ativo: ativo,
    })
  }

  listarTodosLivros(page = 1, size = 12): Observable<LivroListResponse> {
    const params = new HttpParams().set('page', String(page)).set('size', String(size))
    return this.http.get<LivroListResponse>(`${this.baseUrl}/livros`, { params })
  }
}
