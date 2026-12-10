// Native (Android / iOS) integration via Capacitor.
// On the normal website every function here is a no-op.
import { Capacitor } from '@capacitor/core';

export const isNativeApp = Capacitor.isNativePlatform();
export const nativePlatform = Capacitor.getPlatform(); // 'web' | 'android' | 'ios'

export async function initNativeApp() {
  if (!isNativeApp) return;
  document.documentElement.classList.add('native-app', `platform-${nativePlatform}`);

  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: Style.Light });
    if (nativePlatform === 'android') {
      await StatusBar.setBackgroundColor({ color: '#ffffff' });
    }
  } catch (e) {
    console.warn('StatusBar not available', e);
  }

  try {
    const { App } = await import('@capacitor/app');
    // Android hardware back button: go back in the app, exit on the home screen.
    App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && window.location.pathname !== '/') {
        window.history.back();
      } else {
        App.exitApp();
      }
    });
  } catch (e) {
    console.warn('App plugin not available', e);
  }

  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch (e) {
    /* ignore */
  }
}
