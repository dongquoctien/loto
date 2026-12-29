import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { InstallBannerComponent } from './core/components/install-banner.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, InstallBannerComponent],
  template: '<router-outlet /><app-install-banner />',
})
export class App {}
