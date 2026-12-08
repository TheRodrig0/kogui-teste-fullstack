import { Component, computed, inject, signal } from '@angular/core'
import { Router, RouterLink, RouterLinkActive } from '@angular/router'
import { PerfilUsuario } from '../../../core/models/auth.model'
import { AuthService } from '../../../core/services/auth.service'

interface LinkMenu {
  rota: string
  texto: string
  icone?: string
}

const LINKS_POR_PERFIL: Record<PerfilUsuario, LinkMenu[]> = {
  LEITOR: [{ rota: '/favoritos', texto: 'Favoritos' }],
  ESCRITOR: [{ rota: '/escritor/livros', texto: 'Minhas Obras' }],
  BACKOFFICE: [{ rota: '/backoffice', texto: 'BackOffice', icone: 'icons/settings.svg' }],
}

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.scss',
})
export class NavbarComponent {
  private readonly auth = inject(AuthService)
  private readonly router = inject(Router)

  readonly menuAberto = signal(false)
  readonly isAuthenticated = this.auth.isAuthenticated

  readonly badgeUsuario = computed(() => {
    const user = this.auth.currentUser()
    if (!user) return ''
    return user.Perfil === 'BACKOFFICE' ? 'BACKOFFICE' : `${user.Nome} · ${user.Perfil}`
  })

  readonly links = computed(() => {
    const perfil = this.auth.userRole()
    return perfil ? LINKS_POR_PERFIL[perfil] : []
  })

  alternarMenu(): void {
    this.menuAberto.update((aberta) => !aberta)
  }

  fecharMenu(): void {
    this.menuAberto.set(false)
  }

  sair(): void {
    this.fecharMenu()
    this.auth.logout()
    void this.router.navigate(['/'])
  }
}
