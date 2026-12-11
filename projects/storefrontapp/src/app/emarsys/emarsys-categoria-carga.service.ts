import { Injectable, OnDestroy, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { WindowRef } from '@spartacus/core';

/** Ligado: entrar numa categoria por um link abre a página com carga completa */
const ATIVO = true;

/**
 * A Web Channel do Emarsys (wploader / wpes6) lê o endereço da página uma vez, no
 * carregamento, e só então busca as campanhas. Na loja de página única, quem entra numa
 * categoria pela navegação interna não recebe o banner da categoria.
 *
 * Este serviço intercepta o clique em links para OUTRA categoria (`/c/<código>`) e abre a
 * página com carga completa, para a Web Channel buscar as campanhas daquela categoria.
 * Filtros, ordenação e paginação dentro da mesma categoria continuam na navegação interna.
 * Para desligar: `ATIVO = false`.
 */
@Injectable({ providedIn: 'root' })
export class EmarsysCategoriaCargaService implements OnDestroy {
  protected winRef = inject(WindowRef);
  protected platformId = inject(PLATFORM_ID);
  protected iniciado = false;

  protected aoClicar = (ev: MouseEvent) => {
    if (
      ev.defaultPrevented ||
      ev.button !== 0 ||
      ev.metaKey ||
      ev.ctrlKey ||
      ev.shiftKey ||
      ev.altKey
    ) {
      return;
    }
    const alvo = (ev.target as Element | null)?.closest?.('a[href]') as
      | HTMLAnchorElement
      | null;
    if (!alvo || (alvo.target && alvo.target !== '_self')) {
      return;
    }
    const w = this.winRef.nativeWindow;
    if (!w) {
      return;
    }
    let destino: URL;
    try {
      destino = new URL(alvo.href, w.location.href);
    } catch {
      return;
    }
    if (destino.origin !== w.location.origin) {
      return;
    }
    const categoria = this.categoria(destino.pathname);
    if (!categoria || categoria === this.categoria(w.location.pathname)) {
      return;
    }
    ev.preventDefault();
    ev.stopImmediatePropagation();
    w.location.assign(destino.href);
  };

  iniciar(): void {
    if (!ATIVO || this.iniciado || !isPlatformBrowser(this.platformId)) {
      return;
    }
    this.iniciado = true;
    // captura: roda antes do routerLink do Angular
    this.winRef.document?.addEventListener('click', this.aoClicar, true);
  }

  ngOnDestroy(): void {
    this.winRef.document?.removeEventListener('click', this.aoClicar, true);
  }

  /** Código da categoria em .../c/<código> (ou undefined) */
  protected categoria(caminho: string): string | undefined {
    const m = caminho.match(/\/c\/([^/?#]+)\/?$/);
    return m ? decodeURIComponent(m[1]) : undefined;
  }
}
