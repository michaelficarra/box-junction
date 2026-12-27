import { readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

/** Reads one of the files that are published with the game, in place of the network. */
export const readPublic = async (path: string) => new Uint8Array(await readFile(new URL(`../public/${path}`, import.meta.url)));

/** A test case from `tests/fixtures`: `#` lines that describe it, a board diagram, a blank line, and the expected result. */
export interface Fixture {
  name: string;
  description: string;
  /** The board as 1 line of text, with the diagram's line breaks removed. */
  board: string;
  expected: string[];
}

/** Loads every fixture in a directory, so that adding a case only means adding a file. */
export function fixtures(directory: string): Fixture[] {
  const root = new URL(`fixtures/${directory}/`, import.meta.url);
  return readdirSync(root).filter(file => file.endsWith('.txt')).sort().map(file => {
    const lines = readFileSync(new URL(file, root), 'utf8').trimEnd().split('\n');
    const description = lines.filter(line => line.startsWith('#')).map(line => line.slice(1).trim()).join(' ');
    const [diagram, expected = ''] = lines.filter(line => !line.startsWith('#')).join('\n').split('\n\n');
    return { name: file.replace('.txt', ''), description, board: diagram.replaceAll('\n', ''), expected: expected.split('\n').filter(Boolean) };
  });
}

/** Reads a `name: value` line from a fixture's expected result. */
export function field(fixture: Fixture, name: string): string {
  const line = fixture.expected.find(text => text.startsWith(`${name}: `));
  if (line === undefined) throw new Error(`${fixture.name} has no "${name}" line`);
  return line.slice(name.length + 2);
}
