import { Routes } from '@angular/router'
import { roleGuard } from './core/guards/auth.guard'

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/catalogo/catalogo.component').then((m) => m.CatalogoComponent),
  },
  {
    path: 'livros/:id/editar',
    canActivate: [roleGuard(['ESCRITOR', 'BACKOFFICE'])],
    loadComponent: () =>
      import('./features/livro-form/livro-form.component').then((m) => m.LivroFormComponent),
  },
  {
    path: 'livros/:id',
    loadComponent: () =>
      import('./features/livro-detalhe/livro-detalhe.component').then(
        (m) => m.LivroDetalheComponent,
      ),
  },
  {
    path: 'entrar',
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'criar-conta',
    loadComponent: () =>
      import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'favoritos',
    canActivate: [roleGuard(['LEITOR'])],
    loadComponent: () =>
      import('./features/favoritos/favoritos.component').then((m) => m.FavoritosComponent),
  },
  {
    path: 'escritor/livros/novo',
    canActivate: [roleGuard(['ESCRITOR'])],
    loadComponent: () =>
      import('./features/livro-form/livro-form.component').then((m) => m.LivroFormComponent),
  },
  {
    path: 'escritor/livros',
    canActivate: [roleGuard(['ESCRITOR'])],
    loadComponent: () =>
      import('./features/escritor/escritor-livros.component').then(
        (m) => m.EscritorLivrosComponent,
      ),
  },
  {
    path: 'backoffice',
    canActivate: [roleGuard(['BACKOFFICE'])],
    loadComponent: () =>
      import('./features/backoffice/backoffice.component').then((m) => m.BackofficeComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
]
