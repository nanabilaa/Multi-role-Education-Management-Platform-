const config = {
  appId: 'id.my.bimbelcbs.app',
  appName: 'Bimbel CBS',
  webDir: 'public',
  server: {
    url: 'https://bimbelcbs.my.id',
    cleartext: false,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
}

export default config
