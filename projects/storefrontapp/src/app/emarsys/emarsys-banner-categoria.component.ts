import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  AuthService,
  PageMetaService,
  RoutingService,
  WindowRef,
} from '@spartacus/core';
import { UserAccountFacade } from '@spartacus/user/account/root';
import { Observable, Subscription, combineLatest, of } from 'rxjs';
import {
  catchError,
  distinctUntilChanged,
  map,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs/operators';
import { FlaI18nService } from '../i18n/fla-i18n.service';
import { SocioService } from '../socio/socio.service';
import {
  EMARSYS_RECO_CONTAINER,
  EmarsysCategoriaService,
  EmarsysRecomendacao,
} from './emarsys-categoria.service';

/** Zona (seletor) das campanhas Embedded do Emarsys: #fla-emarsys-alvo */
export const EMARSYS_BANNER_ALVO = 'fla-emarsys-alvo';

/** Contexto que a loja oferece ao conteúdo do Emarsys (Web Channel) */
export interface FlaEmarsysContexto {
  categoria: string;
  categoriaNome: string;
  publico: 'socio' | 'nao-socio';
  plano: string;
  nome: string;
  logado: boolean;
}

/**
 * Banner personalizado do Emarsys nas páginas de categoria, acima da grade de produtos.
 *
 * - `#fla-emarsys-alvo`: zona da campanha **Embedded** de Web Channel do Emarsys (o
 *   Emarsys troca este elemento pelo banner). Fica dentro de `#fla-emarsys-banner`, e a
 *   loja recria um alvo vazio a cada troca de categoria (na loja de página única o
 *   banner da categoria anterior não pode ficar). Sem campanha, o espaço some.
 * - Contexto para o conteúdo do Emarsys, no próprio elemento e em
 *   `window.FlaEmarsys`: `data-categoria`, `data-publico` (`socio` / `nao-socio`),
 *   `data-plano`, `data-logado`. No HTML da campanha:
 *   - `data-fla-publico="socio"` / `"nao-socio"`: o bloco só aparece para esse público;
 *   - `data-fla="nome"`, `data-fla="categoria"`, `data-fla="plano"`: a loja escreve o
 *     primeiro nome do torcedor, o nome da categoria e o plano dentro do elemento
 *     (o texto que já estiver nele fica para quem não está logado).
 * - Faixa "Recomendados para você": produtos do **Emarsys Predict** (lógica
 *   `CATEGORY`), pedidos pelo rastreamento junto com o `category` da página.
 */
@Component({
  selector: 'fla-emarsys-banner-categoria',
  templateUrl: './emarsys-banner-categoria.component.html',
  styleUrls: ['./emarsys-banner-categoria.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // o HTML do Emarsys entra depois: as regras de público valem para ele também
  encapsulation: ViewEncapsulation.None,
})
export class EmarsysBannerCategoriaComponent
  implements AfterViewInit, OnDestroy
{
  protected routing = inject(RoutingService);
  protected pageMeta = inject(PageMetaService);
  protected auth = inject(AuthService);
  protected userAccount = inject(UserAccountFacade);
  protected socio = inject(SocioService);
  protected categoriaService = inject(EmarsysCategoriaService);
  protected i18n = inject(FlaI18nService);
  protected winRef = inject(WindowRef);
  protected zone = inject(NgZone);
  protected platformId = inject(PLATFORM_ID);

  readonly recoId = EMARSYS_RECO_CONTAINER;

  @ViewChild('banner') banner?: ElementRef<HTMLElement>;

  protected categoria$: Observable<string | undefined> = this.routing
    .getRouterState()
    .pipe(
      map((s) =>
        s?.state?.semanticRoute === 'category'
          ? String(s.state.params?.['categoryCode'] ?? '')
          : undefined
      ),
      distinctUntilChanged(),
      shareReplay({ bufferSize: 1, refCount: true })
    );

  readonly contexto$: Observable<FlaEmarsysContexto | null> =
    this.categoria$.pipe(
      switchMap((categoria) =>
        categoria
          ? combineLatest([
              this.nomeCategoria$(),
              this.torcedor$(),
              this.socio.getMembership().pipe(
                catchError(() => of(null)),
                startWith(null)
              ),
            ]).pipe(
              map(([categoriaNome, torcedor, membership]) => ({
                categoria,
                categoriaNome,
                publico:
                  membership?.member && !membership.suspended
                    ? ('socio' as const)
                    : ('nao-socio' as const),
                plano: membership?.member?.name ?? '',
                nome: torcedor.nome,
                logado: torcedor.logado,
              }))
            )
          : of(null)
      ),
      shareReplay({ bufferSize: 1, refCount: true })
    );

  readonly recomendacoes$: Observable<EmarsysRecomendacao[]> = combineLatest([
    this.categoria$,
    this.categoriaService.recomendacoes$,
  ]).pipe(
    map(([categoria, recos]) =>
      categoria && recos ? recos.itens.slice(0, 8) : []
    )
  );

  protected contexto?: FlaEmarsysContexto | null;
  protected sub = new Subscription();
  protected observer?: MutationObserver;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.sub.add(
      this.contexto$.subscribe((ctx) => {
        const novaCategoria = ctx?.categoria !== this.contexto?.categoria;
        this.contexto = ctx;
        this.publicar(ctx);
        // o elemento do banner só existe com contexto: espera o Angular desenhar
        setTimeout(() => {
          if (novaCategoria) {
            this.novoAlvo();
          }
          this.observar();
        });
      })
    );
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
    this.observer?.disconnect();
  }

  preco(valor?: number): string {
    return valor !== undefined && !isNaN(valor) ? this.i18n.money(valor) : '';
  }

  // ---------------------------------------------------------------------------

  protected nomeCategoria$(): Observable<string> {
    return this.pageMeta.getMeta().pipe(
      map((meta) => {
        const trilha = meta?.breadcrumbs ?? [];
        return trilha.length > 1
          ? (trilha[trilha.length - 1].label ?? '')
          : (meta?.heading ?? meta?.title ?? '');
      }),
      startWith(''),
      distinctUntilChanged()
    );
  }

  protected torcedor$(): Observable<{ nome: string; logado: boolean }> {
    return this.auth.isUserLoggedIn().pipe(
      switchMap((logado) =>
        logado
          ? this.userAccount.get().pipe(
              map((u) => ({
                logado: true,
                nome:
                  (u?.firstName || u?.name || '').trim().split(/\s+/)[0] ?? '',
              }))
            )
          : of({ logado: false, nome: '' })
      ),
      catchError(() => of({ logado: false, nome: '' })),
      distinctUntilChanged((a, b) => a.logado === b.logado && a.nome === b.nome)
    );
  }

  /** window.FlaEmarsys + evento para scripts da campanha */
  protected publicar(ctx: FlaEmarsysContexto | null): void {
    const w = this.winRef.nativeWindow as
      | (Window & { FlaEmarsys?: FlaEmarsysContexto | null })
      | undefined;
    if (!w) {
      return;
    }
    w.FlaEmarsys = ctx;
    try {
      w.dispatchEvent(new CustomEvent('fla-emarsys-contexto', { detail: ctx }));
    } catch {
      // navegador sem CustomEvent: só a variável
    }
    this.preencher();
  }

  /** Limpa o banner da categoria anterior e põe a zona vazia para o Emarsys */
  protected novoAlvo(): void {
    const banner = this.banner?.nativeElement;
    const doc = this.winRef.document;
    if (!banner || !doc) {
      return;
    }
    this.observer?.disconnect();
    banner.innerHTML = '';
    const alvo = doc.createElement('div');
    alvo.id = EMARSYS_BANNER_ALVO;
    alvo.className = 'fla-emarsys-alvo';
    banner.appendChild(alvo);
  }

  /** Reaplica nome/categoria/plano sempre que o Emarsys troca o conteúdo */
  protected observar(): void {
    const alvo = this.banner?.nativeElement;
    this.observer?.disconnect();
    if (!alvo || typeof MutationObserver === 'undefined') {
      return;
    }
    this.zone.runOutsideAngular(() => {
      this.observer = new MutationObserver(() => this.preencher());
      this.observer.observe(alvo, { childList: true, subtree: true });
    });
    this.preencher();
  }

  protected preencher(): void {
    const alvo = this.banner?.nativeElement;
    const ctx = this.contexto;
    if (!alvo || !ctx) {
      return;
    }
    this.observer?.disconnect();
    const valores: Record<string, string> = {
      nome: ctx.nome,
      categoria: ctx.categoriaNome,
      plano: ctx.plano,
    };
    alvo.querySelectorAll<HTMLElement>('[data-fla]').forEach((el) => {
      const campo = el.getAttribute('data-fla') ?? '';
      if (!(campo in valores)) {
        return;
      }
      if (!el.hasAttribute('data-fla-padrao')) {
        el.setAttribute('data-fla-padrao', el.textContent ?? '');
      }
      el.textContent =
        valores[campo] || el.getAttribute('data-fla-padrao') || '';
    });
    const vazio =
      !(alvo.textContent ?? '').trim() &&
      !alvo.querySelector('img, picture, video, iframe, svg');
    alvo.classList.toggle('fla-emarsys-banner--vazio', vazio);
    this.observer?.observe(alvo, { childList: true, subtree: true });
  }
}
