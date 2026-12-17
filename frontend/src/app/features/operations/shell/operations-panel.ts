import { OperationsHistoryState } from '../history/operations-history-state';
import { NgTemplateOutlet, registerLocaleData } from '@angular/common';
import localeEsPe from '@angular/common/locales/es-PE';
import { Component, DestroyRef, ElementRef, HostListener, inject, OnInit, signal, viewChild } from '@angular/core';
import { OperationsAccess, OperationsCredentials } from '../session/access/operations-access';
import { AdminPanel } from '../../../components/admin-panel/admin-panel';
import { CatalogApiService } from '../../../services/catalog-api.service';
import { LocalCatalogAdapter } from '../../../services/local-catalog-adapter.service';
import { OperationsTheme } from './operations-theme';
import { OperationsSalon } from '../salon/operations-salon';
import { OperationsCash } from '../cash/operations-cash';
import { OperationsInventory } from '../inventory/operations-inventory';
import { InventoryIncidents } from '../inventory/incidents/inventory-incidents';
import { OperationsSettingsPanel } from '../settings/general/operations-settings';
import { OperationsWorkflowReports } from '../reports/operations-workflow-reports';
import { OperationsSalesReports } from '../reports/operations-sales-reports';
import { OperationsMenuSettings } from '../menu/operations-menu-settings';
import { OperationsDashboard } from '../dashboard/operations-dashboard';
import { RemovalConfirmationDialog } from '../../../components/removal-confirmation/removal-confirmation';
import { RemovalConfirmation } from '../../../services/removal-confirmation.service';
import { OperationsPageId } from '../navigation/operations-navigation';
import { OperationsPermissions } from '../navigation/operations-permissions';
import { OperationsNavigationState } from '../navigation/operations-navigation-state';
import { OperationsSession } from '../session/operations-session';
import { OperationsSound } from '../settings/sound/operations-sound';
import { OperationsFeed } from '../orders/operations-feed';
import { OperationsOrderActions } from '../orders/operations-order-actions';
import { OperationsNotices } from '../shared/operations-notices';
import { OperationsHistory } from '../history/operations-history';
import { OperationsTeam } from '../settings/team/operations-team';
import { OperationsSoundSettings } from '../settings/sound/operations-sound-settings';
import { OperationsAppearance } from '../settings/appearance/operations-appearance';
import { OperationsAppearanceSettings } from '../settings/appearance/operations-appearance-settings';
import { OperationsKitchenPage } from '../kitchen/operations-kitchen-page';
import { OperationsOrderDialogs } from '../orders/dialogs/operations-order-dialogs';
registerLocaleData(localeEsPe);
@Component({
  selector: 'app-operations-panel',
  imports: [NgTemplateOutlet, OperationsAccess, AdminPanel, OperationsTheme, OperationsSalon,
    OperationsCash, OperationsInventory, InventoryIncidents, OperationsSettingsPanel, OperationsWorkflowReports,
    OperationsSalesReports, OperationsMenuSettings, OperationsDashboard, RemovalConfirmationDialog,
    OperationsHistory, OperationsTeam, OperationsSoundSettings, OperationsAppearanceSettings, OperationsKitchenPage, OperationsOrderDialogs],
  providers: [{ provide: CatalogApiService, useClass: LocalCatalogAdapter }, OperationsPermissions,
    OperationsNavigationState, OperationsSession, OperationsSound, OperationsFeed, OperationsOrderActions, OperationsNotices,
    OperationsHistoryState, OperationsAppearance],
  host: { '[class.dark-theme]': "appearance.theme() === 'dark'" },
  templateUrl: './operations-panel.html',
  styleUrls: ['./operations-panel.scss', './operations-navigation.scss'],
})
export class OperationsPanel implements OnInit {
  private readonly historyState = inject(OperationsHistoryState);
  readonly session = inject(OperationsSession);
  readonly permissions = inject(OperationsPermissions);
  readonly navigation = inject(OperationsNavigationState);
  readonly sidebarHidden = signal(false);
  readonly audio = inject(OperationsSound);
  readonly appearance = inject(OperationsAppearance);
  readonly feed = inject(OperationsFeed);
  readonly actions = inject(OperationsOrderActions);
  readonly notices = inject(OperationsNotices);
  readonly removalConfirmation = inject(RemovalConfirmation);
  private readonly navigationDialog = viewChild<ElementRef<HTMLDialogElement>>('navigationDialog');
  private displayedPage?: OperationsPageId;
  private destroyed = false;
  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.removalConfirmation.finish(false);
    });
  }
  async ngOnInit(): Promise<void> {
    await this.initialize();
    if (!this.destroyed) this.feed.start();
  }
  async initialize(): Promise<void> {
    if (await this.session.initialize() && !this.destroyed) await this.afterLogin();
  }
  async signIn(credentials: OperationsCredentials): Promise<void> {
    if (await this.session.signIn(credentials) && !this.destroyed) await this.afterLogin();
  }
  async signOut(): Promise<void> {
    if (!(await this.session.signOut()))
      return;
    this.feed.reset();
    this.historyState.reset();
    this.actions.reset();
    this.audio.muteSound(false);
    this.notices.dismiss();
    this.closeNavigation();
    this.navigation.reset();
    this.displayedPage = undefined;
    this.removalConfirmation.finish(false);
  }
  private async afterLogin(): Promise<void> {
    this.feed.reset();
    this.audio.restoreSound();
    await Promise.all([this.syncViewFromUrl(), this.feed.refresh()]);
  }
  openNavigation(): void {
    const dialog = this.navigationDialog()?.nativeElement;
    if (!dialog)
      return;
    const group = this.navigation.activeGroup();
    this.navigation.expandedGroups.update((groups) => groups.includes(group) ? groups : [...groups, group]);
    dialog.showModal();
    requestAnimationFrame(() => {
      dialog.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    });
  }
  closeNavigation(): void {
    this.navigationDialog()?.nativeElement.close();
  }
  @HostListener('window:popstate')
  @HostListener('window:hashchange')
  async syncViewFromUrl(): Promise<void> {
    if (this.navigation.syncViewFromUrl()) this.showPage();
  }
  navigate(event: MouseEvent, page: OperationsPageId): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    this.closeNavigation();
    void this.selectView(page);
  }
  async selectView(page: OperationsPageId): Promise<void> {
    if (this.navigation.selectView(page)) this.showPage();
  }
  private showPage(): void {
    const page = this.navigation.page();
    if (page === this.displayedPage)
      return;
    this.displayedPage = page;
    this.actions.closeDialogs();
    this.removalConfirmation.finish(false);
    this.session.error.set('');
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  }
  async salonLayoutSaved(): Promise<void> {
    this.notices.show('Plano del salón guardado.');
    await this.feed.refresh();
  }
}
