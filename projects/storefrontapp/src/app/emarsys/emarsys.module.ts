import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { OutletPosition, provideOutlet } from '@spartacus/storefront';
import { FlaI18nModule } from '../i18n/fla-i18n.service';
import { EmarsysBannerCategoriaComponent } from './emarsys-banner-categoria.component';
import { EmarsysCategoriaCargaService } from './emarsys-categoria-carga.service';
import { EmarsysTrackingService } from './emarsys-tracking.service';

/**
 * Integração da loja com o Emarsys (Web Extend). A tag do Emarsys fica no
 * index.html; este módulo liga o serviço que manda os comandos a cada
 * página e põe o banner personalizado acima da grade das categorias
 * (Web Channel + Predict). Para desligar: tirar a tag do index.html (o serviço
 * não manda nada sem ela) ou tirar o módulo do AppModule.
 */
@NgModule({
  imports: [CommonModule, FlaI18nModule],
  declarations: [EmarsysBannerCategoriaComponent],
  providers: [
    // banner do Emarsys acima da grade de produtos (só aparece na rota de categoria)
    provideOutlet({
      id: 'CMSProductListComponent',
      position: OutletPosition.BEFORE,
      component: EmarsysBannerCategoriaComponent,
    }),
  ],
})
export class EmarsysModule {
  constructor(
    tracking: EmarsysTrackingService,
    categoriaCarga: EmarsysCategoriaCargaService
  ) {
    tracking.iniciar();
    // a Web Channel só busca campanhas na carga da página: categoria nova abre com carga completa
    categoriaCarga.iniciar();
  }
}
