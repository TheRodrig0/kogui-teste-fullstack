import { CommonModule } from '@angular/common'
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { catchError, concatMap, finalize, from, of, switchMap } from 'rxjs'
import { ImagemLivroInput } from '../../core/models/livro.model'
import { AuthService } from '../../core/services/auth.service'
import { LivroService } from '../../core/services/livro.service'
import { extractApiError } from '../../core/utils/api-error'

@Component({
  selector: 'app-livro-form',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './livro-form.component.html',
  styleUrl: './livro-form.component.scss',
})
export class LivroFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly destroyRef = inject(DestroyRef)
  readonly livroService = inject(LivroService)
  readonly auth = inject(AuthService)

  readonly livroId = signal<number | null>(null)
  readonly nome = signal('')
  readonly descricao = signal('')
  readonly disponivel = signal(true)
  readonly imagens = signal<ImagemLivroInput[]>([])

  readonly carregando = signal(false)
  readonly erroCarregamento = signal<string | null>(null)
  readonly enviandoImagens = signal(false)
  readonly erroUpload = signal<string | null>(null)
  readonly salvando = signal(false)
  readonly erroSubmit = signal<string | null>(null)

  readonly maxImagens = 5
  readonly isEdit = computed(() => this.livroId() !== null)
  readonly imagensValidas = computed(
    () => this.imagens().length >= 3 && this.imagens().length <= this.maxImagens,
  )
  readonly rotaRetorno = computed(() =>
    this.auth.userRole() === 'BACKOFFICE' ? ['/backoffice'] : ['/escritor/livros'],
  )

  ngOnInit(): void {
    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const rawId = params.get('id')
          if (!rawId) {
            this.livroId.set(null)
            this.erroCarregamento.set(null)
            this.carregando.set(false)
            return of(null)
          }

          const id = Number(rawId)
          if (!Number.isInteger(id) || id <= 0) {
            this.livroId.set(null)
            this.erroCarregamento.set('Identificador de livro inválido.')
            this.carregando.set(false)
            return of(null)
          }

          this.livroId.set(id)
          this.carregando.set(true)
          this.erroCarregamento.set(null)

          return this.livroService.obterDetalhe(id).pipe(
            catchError((err: unknown) => {
              this.erroCarregamento.set(
                extractApiError(err, 'Não foi possível carregar os dados da obra.'),
              )
              this.carregando.set(false)
              return of(null)
            }),
          )
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((livro) => {
        if (!livro) return
        this.nome.set(livro.Nome)
        this.descricao.set(livro.Descricao)
        this.disponivel.set(livro.Disponivel)
        const ordenadas = [...(livro.imagens ?? [])]
          .sort((a, b) => a.Ordem - b.Ordem)
          .map((img, idx) => ({
            Caminho: img.Caminho,
            Ordem: idx + 1,
          }))
        this.imagens.set(ordenadas)
        this.carregando.set(false)
      })
  }

  onArquivosSelecionados(event: Event): void {
    const input = event.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''

    if (files.length === 0) return

    const vagas = this.maxImagens - this.imagens().length
    if (vagas <= 0 || files.length > vagas) {
      this.erroUpload.set(`Cada livro pode ter no máximo ${this.maxImagens} imagens.`)
      return
    }

    this.erroUpload.set(null)
    this.enviandoImagens.set(true)

    from(files)
      .pipe(
        concatMap((file) =>
          this.livroService.uploadImagem(file).pipe(
            catchError((err: unknown) => {
              this.erroUpload.set(extractApiError(err, `Falha ao enviar "${file.name}".`))
              return of(null)
            }),
          ),
        ),
        finalize(() => this.enviandoImagens.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        if (!res) return
        const atual = this.imagens()
        const proximo = this.normalizarOrdem([
          ...atual,
          { Caminho: res.Caminho, Ordem: atual.length + 1 },
        ])
        this.imagens.set(proximo)
      })
  }

  moverImagem(index: number, direcao: -1 | 1): void {
    const destino = index + direcao
    const lista = [...this.imagens()]
    if (destino < 0 || destino >= lista.length) return

    const [movida] = lista.splice(index, 1)
    lista.splice(destino, 0, movida)
    this.imagens.set(this.normalizarOrdem(lista))
  }

  removerImagem(index: number): void {
    const lista = this.imagens().filter((_, idx) => idx !== index)
    this.imagens.set(this.normalizarOrdem(lista))
  }

  submeter(): void {
    this.erroSubmit.set(null)

    const nomeLimpo = this.nome().trim()
    const descricaoLimpa = this.descricao().trim()
    const imagensNormalizadas = this.normalizarOrdem(this.imagens())

    if (!nomeLimpo) {
      this.erroSubmit.set('Informe o nome do livro.')
      return
    }
    if (nomeLimpo.length > 200) {
      this.erroSubmit.set('O nome do livro deve ter no máximo 200 caracteres.')
      return
    }
    if (!descricaoLimpa) {
      this.erroSubmit.set('Informe a descrição ou sinopse da obra.')
      return
    }
    if (descricaoLimpa.length > 5000) {
      this.erroSubmit.set('A descrição deve ter no máximo 5000 caracteres.')
      return
    }
    if (imagensNormalizadas.length < 3) {
      this.erroSubmit.set('Envie pelo menos 3 imagens para a galeria do livro.')
      return
    }
    if (imagensNormalizadas.length > this.maxImagens) {
      this.erroSubmit.set(`Cada livro pode ter no máximo ${this.maxImagens} imagens.`)
      return
    }

    const payload = {
      Nome: nomeLimpo,
      Descricao: descricaoLimpa,
      Disponivel: this.disponivel(),
      Imagens: imagensNormalizadas,
    }

    this.salvando.set(true)
    const id = this.livroId()
    const req$ = id ? this.livroService.atualizar(id, payload) : this.livroService.criar(payload)

    req$
      .pipe(
        finalize(() => this.salvando.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          void this.router.navigate(this.rotaRetorno())
        },
        error: (err: unknown) => {
          this.erroSubmit.set(
            extractApiError(err, 'Não foi possível salvar a obra. Tente novamente.'),
          )
        },
      })
  }

  private normalizarOrdem(lista: ImagemLivroInput[]): ImagemLivroInput[] {
    return lista.map((img, index) => ({
      Caminho: img.Caminho,
      Ordem: index + 1,
    }))
  }
}
