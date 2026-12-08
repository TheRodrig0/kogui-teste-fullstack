import { CommonModule } from '@angular/common'
import { Component, DestroyRef, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { PerfilUsuario } from '../../../core/models/auth.model'
import { AuthService } from '../../../core/services/auth.service'
import { extractApiError } from '../../../core/utils/api-error'

const ROTA_POR_PERFIL: Record<PerfilUsuario, string[]> = {
  BACKOFFICE: ['/backoffice'],
  ESCRITOR: ['/escritor/livros'],
  LEITOR: ['/favoritos'],
}

@Component({
  selector: 'app-login',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly authService = inject(AuthService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)

  readonly login = signal('')
  readonly senha = signal('')
  readonly carregando = signal(false)
  readonly erro = signal<string | null>(null)

  entrar(): void {
    const loginLimpo = this.login().trim()
    const senhaAtual = this.senha()

    if (!loginLimpo || !senhaAtual) {
      this.erro.set('Informe seu login e sua senha para continuar.')
      return
    }

    this.carregando.set(true)
    this.erro.set(null)

    this.authService
      .login({ Login: loginLimpo, Senha: senhaAtual })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.carregando.set(false)
          const redirect = this.route.snapshot.queryParamMap.get('redirect')
          if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
            void this.router.navigateByUrl(redirect)
            return
          }
          const destino = ROTA_POR_PERFIL[res.usuario.Perfil] ?? ['/']
          void this.router.navigate(destino)
        },
        error: (err) => {
          this.carregando.set(false)
          this.erro.set(
            extractApiError(err, 'Não foi possível entrar. Verifique suas credenciais.'),
          )
        },
      })
  }
}
