// In disposable test repositories, keep Git's automatic maintenance in the foreground so it is collected before the fixture exits (#3063).
const settings = [["maintenance.autoDetach", "false"], ["gc.autoDetach", "false"]];

export const foregroundMaintenance = Object.freeze(settings.flatMap(([key, value]) => ["-c", `${key}=${value}`]));

// For a fixture that has already removed the inherited Git environment and needs to pass its own settings to child commands.
export function scratchGitConfig(entries) {
  const config = [...entries, ...settings];
  return Object.fromEntries([
    ["GIT_CONFIG_COUNT", String(config.length)],
    ...config.flatMap(([key, value], i) => [[`GIT_CONFIG_KEY_${i}`, key], [`GIT_CONFIG_VALUE_${i}`, value]])
  ]);
}
