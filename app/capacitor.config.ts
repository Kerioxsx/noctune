import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.noctune.player',
  appName: 'Noctune',
  webDir: 'dist-mobile',
  backgroundColor: '#0b0d09',
  server: { androidScheme: 'https', iosScheme: 'capacitor' },
  plugins: {
    // lets the lyrics, video and discovery lookups reach their sites without browser CORS limits
    CapacitorHttp: { enabled: true },
  },
  ios: { contentInset: 'never', allowsLinkPreview: false },
  android: { allowMixedContent: false },
};

export default config;
