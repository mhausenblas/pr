import { test, expect } from '@playwright/test';

test.describe('Landing Page', () => {
	test('renders the hero title and subtitle', async ({ page }) => {
		await page.goto('/');
		await expect(page.locator('h1')).toContainText('ῥεῖ');
		await expect(page.locator('.subtitle')).toContainText('Panta Rhei');
	});

	test('shows the URL input form', async ({ page }) => {
		await page.goto('/');
		const input = page.locator('#repo-url');
		await expect(input).toBeVisible();
		await expect(input).toHaveAttribute('type', 'url');
		await expect(input).toHaveAttribute('placeholder', 'https://github.com/owner/repo');
	});

	test('submit button is disabled when input is empty', async ({ page }) => {
		await page.goto('/');
		const btn = page.locator('button[type="submit"]');
		await expect(btn).toBeDisabled();
	});

	test('submit button enables when URL is entered', async ({ page }) => {
		await page.goto('/');
		await page.fill('#repo-url', 'https://github.com/test/repo');
		const btn = page.locator('button[type="submit"]');
		await expect(btn).toBeEnabled();
	});

	test('shows error for invalid URL', async ({ page }) => {
		await page.goto('/');
		await page.fill('#repo-url', 'https://bitbucket.org/owner/repo');
		await page.click('button[type="submit"]');
		await expect(page.locator('.error')).toContainText('valid GitHub or GitLab');
	});

	test('displays example repository cards', async ({ page }) => {
		await page.goto('/');
		const cards = page.locator('.card');
		await expect(cards).toHaveCount(9); // 9 EXAMPLE_REPOS
	});

	test('each example card has a name and description', async ({ page }) => {
		await page.goto('/');
		const firstCard = page.locator('.card').first();
		await expect(firstCard.locator('h3')).not.toBeEmpty();
		await expect(firstCard.locator('p')).not.toBeEmpty();
	});

	test('shows LLM Settings button', async ({ page }) => {
		await page.goto('/');
		const btn = page.locator('.btn-settings').first();
		await expect(btn).toContainText('LLM Settings');
	});

	test('shows Source API tokens button', async ({ page }) => {
		await page.goto('/');
		const btn = page.locator('.btn-settings').nth(1);
		await expect(btn).toContainText('Source API tokens');
	});

	test('opens LLM Settings modal', async ({ page }) => {
		await page.goto('/');
		await page.locator('.btn-settings').first().click();
		const dialog = page.locator('[role="dialog"][aria-label="LLM Settings"]');
		await expect(dialog).toBeVisible();
		await expect(dialog.locator('h3')).toContainText('LLM Settings');
	});

	test('opens Source Settings modal', async ({ page }) => {
		await page.goto('/');
		await page.locator('.btn-settings').nth(1).click();
		await expect(page.locator('[role="dialog"][aria-label="Source Settings"]')).toBeVisible();
	});

	test('closes settings modal with Done button', async ({ page }) => {
		await page.goto('/');
		await page.locator('.btn-settings').first().click();
		await expect(page.locator('[role="dialog"]')).toBeVisible();
		await page.locator('.btn-primary:has-text("Done")').click();
		await expect(page.locator('[role="dialog"]')).not.toBeVisible();
	});

	test('closes settings modal with Escape key', async ({ page }) => {
		await page.goto('/');
		await page.locator('.btn-settings').first().click();
		await expect(page.locator('[role="dialog"]')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(page.locator('[role="dialog"]')).not.toBeVisible();
	});
});

test.describe('Navigation', () => {
	test('navigates to chat page when submitting a valid URL', async ({ page }) => {
		await page.goto('/');
		await page.fill('#repo-url', 'https://github.com/test/repo');
		await page.click('button[type="submit"]');
		await expect(page).toHaveURL(/\/chat\?url=/);
	});

	test('clicking an example card navigates to chat', async ({ page }) => {
		await page.goto('/');
		await page.locator('.card').first().click();
		await expect(page).toHaveURL(/\/chat\?url=/);
	});
});

test.describe('Chat Page', () => {
	test('shows loading state initially', async ({ page }) => {
		await page.goto('/chat?url=https://github.com/test/repo');
		// Should show loading or error (since test/repo doesn't exist)
		const status = page.locator('.status');
		await expect(status.first()).toBeVisible();
	});

	test('shows title bar with Panta Rhei branding', async ({ page }) => {
		await page.goto('/chat?url=https://github.com/test/repo');
		await expect(page.locator('.title-link')).toContainText('πάντα ῥεῖ');
	});

	test('title link navigates back to landing page', async ({ page }) => {
		await page.goto('/chat?url=https://github.com/test/repo');
		await page.locator('.title-link').click();
		await expect(page).toHaveURL('/');
	});

	test('shows provider button in header', async ({ page }) => {
		await page.goto('/chat?url=https://github.com/test/repo');
		// Default provider is Bedrock
		await expect(page.locator('.btn-provider').last()).toContainText('Bedrock');
	});

	test('shows about button', async ({ page }) => {
		await page.goto('/chat?url=https://github.com/test/repo');
		const aboutBtn = page.locator('.btn-about');
		await expect(aboutBtn).toBeVisible();
		await expect(aboutBtn).toContainText('?');
	});

	test('opens and closes about modal', async ({ page }) => {
		await page.goto('/chat?url=https://github.com/test/repo');
		await page.locator('.btn-about').click();
		const modal = page.locator('[role="dialog"][aria-label="About Panta Rhei"]');
		await expect(modal).toBeVisible();
		await expect(modal).toContainText('AI-powered interactive changelog explorer');

		// Close with Escape
		await page.keyboard.press('Escape');
		await expect(modal).not.toBeVisible();
	});

	test('stays on chat page and shows no content if no URL param', async ({ page }) => {
		await page.goto('/chat');
		await expect(page).toHaveURL('/chat');
		// Should show loading or empty state, not crash
		await expect(page.locator('.title-link')).toBeVisible();
	});
});

test.describe('Settings Persistence', () => {
	test('LLM settings persist across page loads', async ({ page }) => {
		await page.goto('/');

		// Open settings and change provider
		await page.locator('.btn-settings').first().click();
		await page.selectOption('select', 'openai');
		await page.locator('.btn-primary:has-text("Done")').click();

		// Reload and check
		await page.reload();
		await expect(page.locator('.btn-settings').first()).toContainText('OpenAI');
	});
});
