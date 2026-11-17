import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'./e2e',testMatch:'lan-pilot.spec.ts',workers:1,timeout:120_000,
  reporter:[['list']],outputDir:'./test-results/lan',
  use:{baseURL:process.env.LAN_TEST_URL??'http://localhost:5173',browserName:'chromium',headless:true,viewport:{width:1440,height:1000},actionTimeout:30_000,screenshot:'only-on-failure',trace:'retain-on-failure'},
})
