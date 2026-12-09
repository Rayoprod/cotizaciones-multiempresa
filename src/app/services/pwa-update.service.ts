import { Injectable, Optional, signal, ApplicationRef } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter, first } from 'rxjs/operators';
import { interval, concat } from 'rxjs';
import { MessageService } from 'primeng/api';

/** Cada cuánto se pregunta si hay versión nueva mientras la app está abierta. */
const CADA_CUANTO_MS = 2 * 60 * 1000;
/** Recién abierta: todavía no hay nada a medio hacer, se actualiza al instante. */
const RECIEN_ABIERTA_MS = 20 * 1000;
/** Si volvió tras estar en segundo plano este tiempo, se actualiza al volver. */
const AUSENCIA_MS = 10 * 60 * 1000;

/**
 * ¿Se recarga ya con la versión nueva? Solo cuando no se pierde nada: recién
 * abierta o al volver después de un buen rato. Si no, espera al próximo cambio
 * de pantalla o a que la persona toque "Actualizar".
 */
export function actualizarAhora(msDesdeQueAbrio: number, msFuera = 0): boolean {
  return msDesdeQueAbrio <= RECIEN_ABIERTA_MS || msFuera >= AUSENCIA_MS;
}

@Injectable({ providedIn: 'root' })
export class PwaUpdateService {
  readonly updateAvailable = signal<boolean>(false);
  readonly canInstallPwa = signal<boolean>(false);
  readonly isCheckingForUpdate = signal<boolean>(false);
  private deferredPrompt: any = null;
  private readonly abiertaEn = Date.now();
  private ocultaDesde: number | null = null;
  private recargando = false;

  constructor(
    private appRef: ApplicationRef,
    private router: Router,
    @Optional() private swUpdate?: SwUpdate,
    @Optional() private messageService?: MessageService
  ) {
    this.initUpdateListener();
    this.initNavigationUpdate();
    this.initInstallPromptListener();
    this.initPeriodicCheck();
    this.initVisibilityCheck();
    this.initUnrecoverableListener();
  }

  private initUpdateListener(): void {
    if (!this.swUpdate?.isEnabled) return;

    this.swUpdate.versionUpdates
      .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
      .subscribe(async () => {
        try {
          // La próxima carga ya usa la versión nueva, sea cuando sea.
          await this.swUpdate?.activateUpdate();
        } catch (err) {
          console.error('No se pudo activar la versión nueva:', err);
        }
        this.updateAvailable.set(true);
        if (actualizarAhora(Date.now() - this.abiertaEn)) this.recargar();
      });
  }

  /** Al cambiar de pantalla con una versión nueva lista: se abre la pantalla ya actualizada. */
  private initNavigationUpdate(): void {
    this.router.events
      .pipe(filter((e): e is NavigationStart => e instanceof NavigationStart))
      .subscribe(e => {
        if (this.updateAvailable() && !this.recargando && typeof window !== 'undefined') {
          this.recargando = true;
          window.location.assign(e.url);
        }
      });
  }

  private recargar(): void {
    if (this.recargando || typeof window === 'undefined') return;
    this.recargando = true;
    window.location.reload();
  }

  private initPeriodicCheck(): void {
    if (!this.swUpdate?.isEnabled) return;

    // Apenas la app está estable y luego cada 2 minutos.
    const appIsStable$ = this.appRef.isStable.pipe(filter(isStable => isStable === true), first());
    const checkInterval$ = concat(appIsStable$, interval(CADA_CUANTO_MS));

    checkInterval$.subscribe(async () => {
      try {
        await this.checkForUpdateInternal();
      } catch (err) {
        console.warn('⚠️ Error al buscar actualización periódica PWA:', err);
      }
    });
  }

  private initVisibilityCheck(): void {
    if (typeof window === 'undefined' || !this.swUpdate?.isEnabled) return;

    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState === 'hidden') {
        this.ocultaDesde = Date.now();
        return;
      }
      const fuera = this.ocultaDesde ? Date.now() - this.ocultaDesde : 0;
      this.ocultaDesde = null;
      if (this.updateAvailable() && actualizarAhora(Infinity, fuera)) {
        this.recargar();
        return;
      }
      await this.checkForUpdateInternal();
    });
  }

  private initUnrecoverableListener(): void {
    if (!this.swUpdate?.isEnabled) return;

    this.swUpdate.unrecoverable.subscribe(event => {
      console.error('❌ Estado de caché PWA no recuperable:', event.reason);
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    });
  }

  private initInstallPromptListener(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('beforeinstallprompt', (e: Event) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this.canInstallPwa.set(true);
    });

    window.addEventListener('appinstalled', () => {
      this.canInstallPwa.set(false);
      this.deferredPrompt = null;
    });
  }

  async checkForUpdateManually(): Promise<boolean> {
    if (!this.swUpdate?.isEnabled) {
      this.messageService?.add({
        severity: 'warn',
        summary: 'Modo Desarrollo',
        detail: 'El Service Worker solo está activo en entornos de producción.',
        life: 3000
      });
      return false;
    }

    this.isCheckingForUpdate.set(true);
    try {
      const hasUpdate = await this.swUpdate.checkForUpdate();
      if (!hasUpdate && !this.updateAvailable()) {
        this.messageService?.add({
          severity: 'success',
          summary: 'Sistema Actualizado',
          detail: 'Estás utilizando la versión más reciente del sistema.',
          life: 3000
        });
      }
      return hasUpdate;
    } catch (err: any) {
      console.error('Error al comprobar actualización manual:', err);
      return false;
    } finally {
      this.isCheckingForUpdate.set(false);
    }
  }

  private async checkForUpdateInternal(): Promise<boolean> {
    if (!this.swUpdate?.isEnabled || this.updateAvailable()) return false;
    try {
      return await this.swUpdate.checkForUpdate();
    } catch {
      return false;
    }
  }

  async promptInstallPwa(): Promise<boolean> {
    if (!this.deferredPrompt) return false;
    this.deferredPrompt.prompt();
    const { outcome } = await this.deferredPrompt.userChoice;
    this.deferredPrompt = null;
    this.canInstallPwa.set(false);
    return outcome === 'accepted';
  }

  reloadApp(): void {
    if (this.swUpdate?.isEnabled && !this.updateAvailable()) {
      this.swUpdate.activateUpdate().finally(() => this.recargar());
    } else {
      this.recargar();
    }
  }
}
