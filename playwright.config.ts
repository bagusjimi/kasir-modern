import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: './tests',
	timeout: 90000,
	testMatch: '*.spec.ts',
	use: {
		baseURL: 'http://127.0.0.1:5188',
		launchOptions: { executablePath: process.env.CHROMIUM_PATH },
		timezoneId: 'UTC'
	},
	webServer: {
		command: 'npm run dev -- --host 127.0.0.1 --port 5188 --strictPort',
		url: 'http://127.0.0.1:5188'
	}
});
