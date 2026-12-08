import { HttpClient } from '@angular/common/http'
import { Injectable, computed, inject, signal } from '@angular/core'
import { Observable, tap } from 'rxjs'
import { environment } from '../../../environments/environment'
import {
  LoginRequest,
  PerfilUsuario,
  RegisterLeitorRequest,
  TokenResponse,
  Usuario,
} from '../models/auth.model'

const TOKEN_KEY = 'estante_access_token'
const USER_KEY = 'estante_usuario'

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient)
  private readonly baseUrl = `${environment.apiUrl}/auth`

  private readonly _user = signal<Usuario | null>(this.loadStoredUser())
  private readonly _token = signal<string | null>(this.loadStoredToken())

  readonly currentUser = this._user.asReadonly()
  readonly isAuthenticated = computed(() => Boolean(this._token() && this._user()))
  readonly userRole = computed<PerfilUsuario | null>(() => this._user()?.Perfil ?? null)

  getToken(): string | null {
    return this._token()
  }

  login(payload: LoginRequest): Observable<TokenResponse> {
    return this.http
      .post<TokenResponse>(`${this.baseUrl}/login`, payload)
      .pipe(tap((res) => this.persistSession(res)))
  }

  registerLeitor(payload: RegisterLeitorRequest): Observable<Usuario> {
    return this.http.post<Usuario>(`${this.baseUrl}/register`, payload)
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    this._token.set(null)
    this._user.set(null)
  }

  private persistSession(res: TokenResponse): void {
    localStorage.setItem(TOKEN_KEY, res.access_token)
    localStorage.setItem(USER_KEY, JSON.stringify(res.usuario))
    this._token.set(res.access_token)
    this._user.set(res.usuario)
  }

  private loadStoredToken(): string | null {
    return localStorage.getItem(TOKEN_KEY)
  }

  private loadStoredUser(): Usuario | null {
    const raw = localStorage.getItem(USER_KEY)
    if (!raw) return null
    try {
      return JSON.parse(raw) as Usuario
    } catch {
      localStorage.removeItem(USER_KEY)
      return null
    }
  }
}
