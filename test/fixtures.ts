// The real responses saved on 17 December 2026. Never edited; tests change copies in memory.
const files = import.meta.glob<string>('./fixtures/2026-12-17/**/*.{json,csv}', { query: '?raw', import: 'default' });

export async function text(name: string): Promise<string> {
  const load = files[`./fixtures/2026-12-17/${name}`];
  if (!load) throw new Error(`No saved response called ${name}`);
  return load();
}
export const json = async <T = any>(name: string): Promise<T> => JSON.parse(await text(name));
