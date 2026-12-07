import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.jingjing.house',
  appName: '鲸鲸的小屋',
  webDir: 'dist',
  backgroundColor: '#06162b',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_whale',
      iconColor: '#5AA9FF',
      sound: 'beep.wav',
    },
  },
}

export default config
