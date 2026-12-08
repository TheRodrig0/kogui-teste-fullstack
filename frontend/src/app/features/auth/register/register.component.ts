import { CommonModule } from '@angular/common'
import { Component, DestroyRef, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { Router, RouterLink } from '@angular/router'
import { AuthService } from '../../../core/services/auth.service'
import { extractApiError } from '../../../core/utils/api-error'

const EMAIL_REGEX = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/

@Component({
  selector: 'app-register',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
export class RegisterComponent {
  private readonly authService = inject(AuthService)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)

  readonly nome = signal('')
  readonly email = signal('')
  readonly login = signal('')
  readonly senha = signal('')
  readonly carregando = signal(false)
  readonly erro = signal<string | null>(null)

  criarConta(): void {
    const nomeLimpo = this.nome().trim()
    const emailLimpo = this.email().trim()
    const loginLimpo = this.login().trim()
    const senhaAtual = this.senha()

    const erroValidacao = this.validarFormulario(nomeLimpo, emailLimpo, loginLimpo, senhaAtual)
    if (erroValidacao) {
      this.erro.set(erroValidacao)
      return
    }

    this.carregando.set(true)
    this.erro.set(null)

    this.authService
      .registerLeitor({
        Nome: nomeLimpo,
        Email: emailLimpo,
        Login: loginLimpo,
        Senha: senhaAtual,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.autenticarAposCadastro(loginLimpo, senhaAtual)
        },
        error: (err) => {
          this.carregando.set(false)
          this.erro.set(
            extractApiError(
              err,
              'Não foi possível criar sua conta. Verifique os dados informados.',
            ),
          )
        },
      })
  }

  private autenticarAposCadastro(login: string, senha: string): void {
    this.authService
      .login({ Login: login, Senha: senha })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.carregando.set(false)
          void this.router.navigate(['/favoritos'])
        },
        error: () => {
          this.carregando.set(false)
          void this.router.navigate(['/entrar'])
        },
      })
  }

  private validarFormulario(
    nome: string,
    email: string,
    login: string,
    senha: string,
  ): string | null {
    if (nome.length < 2) {
      return 'Informe seu nome (mínimo de 2 caracteres).'
    }
    if (!EMAIL_REGEX.test(email)) {
      return 'Informe um endereço de e-mail válido.'
    }
    if (login.length < 3) {
      return 'O login deve ter pelo menos 3 caracteres.'
    }
    if (senha.length < 6) {
      return 'A senha deve ter pelo menos 6 caracteres.'
    }
    if (new TextEncoder().encode(senha).length > 72) {
      return 'A senha deve ter no máximo 72 bytes.'
    }
    return null
  }
}
