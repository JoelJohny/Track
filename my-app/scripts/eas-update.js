// Publishes an EAS Update to one channel, for Android and iOS.
// `eas update --platform all` also exports web, and the web bundle fails on
// react-native-pdf (native only), so each native platform is published on its own.
// Usage: npm run update:preview -- --message "What changed"
const { spawnSync } = require('child_process');

const [channel, ...extraArgs] = process.argv.slice(2);
if (!channel) {
  console.error('Usage: node scripts/eas-update.js <channel> --message "What changed"');
  process.exit(1);
}

// eas is a .cmd shim on Windows, which Node only runs through a shell, so every
// argument is quoted for that shell (the message can contain spaces and quotes).
const quote = (arg) => (process.platform === 'win32'
  ? `"${arg.replace(/"/g, '\\"')}"`
  : `'${arg.replace(/'/g, "'\\''")}'`);

for (const platform of ['android', 'ios']) {
  const args = ['update', '--channel', channel, '--platform', platform, ...extraArgs];
  const result = spawnSync(['eas', ...args.map(quote)].join(' '), { stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    console.error(`eas update failed for ${platform}; nothing was published for the platforms after it.`);
    process.exit(result.status ?? 1);
  }
}
