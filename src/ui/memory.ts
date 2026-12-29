// What the browser remembers for the next time that the game is opened. Even looking there fails if the browser does not allow it.

/** Every site on the same domain shares its storage, so the names say which game this is. */
const key = (name: string) => `box-junction-${name}`;

/** Returns what was last remembered under a name, or `null` if there is nothing. */
export function recall(name: string): string | null {
  try {
    return localStorage.getItem(key(name));
  } catch {
    return null;
  }
}

export function remember(name: string, value: string): void {
  try {
    localStorage.setItem(key(name), value);
  } catch { /* It lasts for as long as the page is open. */ }
}
