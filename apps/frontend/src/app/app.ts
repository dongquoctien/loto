import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { InstallBannerComponent } from './core/components/install-banner.component';
import { NoticeComponent } from './core/components/notice.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, InstallBannerComponent, NoticeComponent],
  template: '<router-outlet /><app-install-banner /><app-notice />',
})
export class App {}
