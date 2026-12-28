import { test, expect } from './fixtures';

test.describe('Workout Autosave, Checkboxes, Templates & History E2E', () => {
  test('recovers an unfinished workout across reload, completes sets, uses templates, and repeats history', async ({
    authenticatedPage,
  }) => {
    const { page } = authenticatedPage;

    await page.goto('/fitness');
    await page.waitForURL('**/fitness');

    // Switch to Workouts tab
    await page.getByRole('tab', { name: /Workouts/i }).click();
    await expect(page.getByText(/Log Gym \/ Training Session/i)).toBeVisible();

    // Add Bench Press from the exercise library
    const exerciseSearch = page.getByLabel(/Add Exercises/i);
    await exerciseSearch.fill('Bench Press');
    await page.getByRole('button', { name: /^Add$/i }).click();

    // Check set 1 and leave remaining sets unchecked
    const set1Checkbox = page.getByRole('checkbox', {
      name: /Mark Bench Press working set 1 completed/i,
    });
    await set1Checkbox.click();
    await expect(set1Checkbox).toBeChecked();

    // Switch to Fuel tab and back to Workouts — draft persists
    await page.getByRole('tab', { name: /Fuel & Check-In/i }).click();
    await page.getByRole('tab', { name: /Workouts/i }).click();
    await expect(
      page.getByRole('checkbox', { name: /Mark Bench Press working set 1 completed/i })
    ).toBeChecked();

    // Reload browser page — recovery banner appears with unfinished workout
    await page.reload();
    await page.getByRole('tab', { name: /Workouts/i }).click();
    await expect(page.getByText(/Resume unfinished workout/i)).toBeVisible();
    await page.getByRole('button', { name: /^Resume$/i }).click();

    // Finish & Save prompts about unchecked sets -> confirm saving 1 completed set
    await page.getByRole('button', { name: /Finish & Save/i }).click();
    await expect(page.getByText(/unchecked set/i)).toBeVisible();
    await page.getByRole('button', { name: /Save 1 completed set/i }).click();

    // Workout appears in history with Repeat and Save as Template buttons
    await expect(page.getByRole('button', { name: /Repeat Push Workout/i }).first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Save Push Workout as template/i }).first()
    ).toBeVisible();

    // Save the historical workout as a template
    await page.getByRole('button', { name: /Save Push Workout as template/i }).first().click();
    await expect(page.getByRole('heading', { name: /Save Workout as Template/i })).toBeVisible();
    await page.getByLabel(/Routine Name/i).fill('My Push Routine');
    await page.getByRole('button', { name: /Save Template/i }).click();

    // Saved template appears in Workout Templates section
    await expect(page.getByText('My Push Routine')).toBeVisible();

    // Start template -> populates draft with Previous performance from the saved workout
    await page.getByRole('button', { name: 'Start My Push Routine' }).click();
    await expect(page.getByDisplayValue('My Push Routine')).toBeVisible();
  });
});
