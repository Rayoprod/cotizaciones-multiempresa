import { Component, ChangeDetectionStrategy } from '@angular/core';
import { PwaUpdateService } from './services/pwa-update.service';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<router-outlet></router-outlet>'
})
export class App {
  // Se crea aquí para buscar versiones nuevas desde la primera pantalla, también en el login.
  constructor(_pwa: PwaUpdateService) {}
}