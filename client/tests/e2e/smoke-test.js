const { chromium } = require('@playwright/test');

async function smokeTest() {
  console.log('Starting smoke test...\n');

  const browser = await chromium.launch({ 
    headless: true,
    args: ['--disable-web-security'] // Disable CORS for dev testing
  });

  const context = await browser.newContext({
    locale: 'en-US',
    timezoneId: 'America/New_York',
  });

  const page = await context.newPage();

  try {
    // Step 1: Register a new account
    console.log('1. Registering new account...');
    await page.goto('http://localhost:5174');
    
    // Form may need a few tries as it might redirect to login
    let attempts = 0;
    let isOnRegisterPage = await page.url().includes('register') || attempts > 3;
    
    while (!isOnRegisterPage && attempts < 5) {
      await page.goto('http://localhost:5174/register');
      await page.waitForLoadState('networkidle');
      isOnRegisterPage = await page.url().includes('register');
      attempts++;
      if (!isOnRegisterPage) await page.waitForTimeout(500);
    }

    if (!isOnRegisterPage) {
      throw new Error('Could not navigate to register page');
    }

    await page.fill('input[name="email"]', 'smoke-test@example.com');
    await page.fill('input[name="password"]', 'Correct-Horse-9!');
    await page.fill('input[name="displayName"]', 'Smoke Tester');
    await page.click('button[type="submit"]');
    
    // Wait for navigation to dashboard
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    console.log('✓ Account registered\n');

    // Check if we're logged in by looking for inbox or task element
    const hasLoggedIn = await page.locator('text=Inbox, text=task, text=add').count() > 0;
    
    if (!hasLoggedIn) {
      console.log('✗ Failed to log in after registration');
      console.log('Current URL:', page.url());
      const errorText = await page.locator('.text-red-600, .error, p').first().textContent();
      if (errorText) console.log('Error:', errorText);
      throw new Error('Login check failed');
    }

    console.log('✓ Logged in successfully');
    
    // Step 2: Create a task
    console.log('\n2. Creating a task...');
    await page.click('button:has-text("Add Task")');
    await page.locator('input[placeholder="Task title"]').fill('Smoke test task');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(500);
    
    const taskExists = await page.locator('text=Smoke test task').count() > 0;
    if (!taskExists) {
      console.log('✗ Task was not created');
      throw new Error('Task creation failed');
    }

    console.log('✓ Task created successfully\n');

    // Step 3: Complete the task
    console.log('3. Completing the task...');
    const completeButton = page.locator('button:has-text("Complete")').first();
    await completeButton.click();
    await page.waitForTimeout(500);
    
    const isCompleted = await page.locator('text=Completed').count() > 0;
    if (!isCompleted) {
      console.log('✗ Task was not marked as complete');
      throw new Error('Task completion failed');
    }

    console.log('✓ Task completed successfully\n');

    // Step 4: Logout
    console.log('4. Logging out...');
    await page.click('button:has-text("Settings")');
    await page.waitForTimeout(300);
    await page.locator('button:has-text("Logout")').click();
    await page.waitForTimeout(1000);

    const isLoggedIn = await page.url().includes('register') || await page.url().includes('login');
    if (!isLoggedIn) {
      console.log('✗ Logout failed');
      throw new Error('Logout failed');
    }

    console.log('✓ Logged out successfully\n');

    // Step 5: Login again and verify persistence
    console.log('5. Logging back in and verifying persistence...');
    await page.fill('input[name="email"]', 'smoke-test@example.com');
    await page.fill('input[name="password"]', 'Correct-Horse-9!');
    await page.click('button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    const taskStillExists = await page.locator('text=Smoke test task').count() > 0;
    if (!taskStillExists) {
      console.log('✗ Task was not persisted after logout/login');
      throw new Error('Data persistence failed');
    }

    const isStillCompleted = await page.locator('text=Completed').count() > 0;
    if (!isStillCompleted) {
      console.log('✗ Task completion state was not persisted');
      throw new Error('State persistence failed');
    }

    console.log('✓ Task state persisted correctly\n');
    console.log('✅ All smoke tests passed!');

  } catch (error) {
    console.error('\n❌ Smoke test failed:', error.message);
    throw error;
  } finally {
    await browser.close();
  }
}

smokeTest().catch(console.error);
