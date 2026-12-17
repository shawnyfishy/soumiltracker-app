function quoted(line: string): string[] {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => m[1]?.replace(/""/g, '"') ?? m[2]);
}

/** Only the columns asked for, in the order asked. Throws when one is missing, because the source changed its layout. */
export function columns(file: string, csv: string, want: string[]): string[][] {
  const lines = csv.split(/\r?\n/), head = lines[0].split(',');
  const at = want.map(name => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`${file} has no column called ${name}`);
    return i;
  });
  const rows: string[][] = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]) continue;
    const cells = lines[i].includes('"') ? quoted(lines[i]) : lines[i].split(',');
    if (cells.length === head.length) rows.push(at.map(k => cells[k]));
  }
  return rows;
}
