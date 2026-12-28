import type { Locator } from '@playwright/test';
import { expect, test, type GamePage } from './page.ts';

test.beforeEach(({ game }) => game.open());

const about = (game: GamePage): Locator => game.page.getByRole('dialog', { name: 'About Box Junction' });

test('11.1: About explains the game, and credits its sources', async ({ game }) => {
  await game.button('About').click();
  const dialog = about(game);
  await expect(dialog).toContainText('A slide of any distance counts as 1 move.');
  await expect(dialog).toContainText('press Space to go through the vehicles');
  await expect(dialog).toContainText('To turn the board, drag the barriers or the road outside them. To tilt the view, scroll, drag up or down with Shift held, or move 2 fingers up or down.');
  await expect(dialog.getByRole('link', { name: 'research on sliding puzzles' })).toHaveAttribute('href', 'https://www.michaelfogleman.com/rush/');
  await expect(dialog.getByRole('link', { name: 'code that goes with the research' })).toHaveAttribute('href', 'https://github.com/fogleman/rush');
  await expect(dialog.getByRole('link', { name: 'on GitHub' })).toHaveAttribute('href', 'https://github.com/michaelficarra/box-junction');
  const licences = await game.page.request.get(new URL((await dialog.getByRole('link', { name: 'open licences' }).getAttribute('href'))!, game.page.url()).href);
  expect(await licences.text()).toContain('SIL Open Font License');
});

test('11.2: About closes in 3 ways, and then gives back the focus', async ({ game }) => {
  const dialog = about(game);
  for (const close of [
    () => dialog.getByRole('button', { name: 'Close' }).click(),
    () => game.page.keyboard.press('Escape'),
    () => game.page.mouse.click(4, 4),
  ]) {
    // Not every browser gives the focus to a button that is clicked, so use the keyboard.
    await game.button('About').press('Enter');
    await expect(dialog).toBeVisible();
    await close();
    await expect(dialog).toBeHidden();
    await expect(game.button('About')).toBeFocused();
  }
});

test('11.3: the game asks for nothing from any other site', async ({ game }) => {
  // The page object notes every request in every test, and fails for any that goes elsewhere. This uses the parts of the game that load something.
  await game.button('Random').click();
  await expect(game.announced).toHaveText(/^New level\./);
  await game.button('About').click();
  await expect(about(game)).toBeVisible();
  await game.page.waitForLoadState('networkidle');
});
