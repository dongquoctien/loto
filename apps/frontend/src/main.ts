import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));

// iOS Safari ignores the viewport's user-scalable=no; its pinch arrives as a gesture event
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
