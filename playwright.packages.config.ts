import {defineConfig} from '@playwright/test';
import base from './playwright.ekyc.config';
export default defineConfig({...base,testDir:'./tests',testMatch:['package-ui/*.spec.ts','accounts-ui/*.spec.ts','products-ui/*.spec.ts','product-search-ui/*.spec.ts']});
