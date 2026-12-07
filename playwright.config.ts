import { defineConfig } from '@playwright/test';
import audit from './playwright.audit.config';
export default defineConfig({ ...audit, testMatch: '**/*.spec.ts' });
