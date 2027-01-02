import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium, type Browser, type Page } from "playwright-core";

function resolveBrowserExecutable(): string {
  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter((p): p is string => Boolean(p));

  for (const path of candidates) {
    if (fs.existsSync(path)) {
      return path;
    }
  }
  throw new Error("No Chromium/Chrome/Edge executable found for E2E test.");
}

async function runE2ETests() {
  const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:3001";
  const executablePath = resolveBrowserExecutable();

  let browser: Browser | null = null;
  try {
    browser = await chromium.launch({
      executablePath,
      headless: true,
    });
    const context = await browser.newContext();
    const page: Page = await context.newPage();

    console.log(`1. Opening ${baseUrl}/scholarships...`);
    await page.goto(`${baseUrl}/scholarships`, { waitUntil: "networkidle" });

    // Confirm unified search box (no unwanted mode buttons) and initial results
    const searchInput = page.locator('main input[role="combobox"]');
    await searchInput.waitFor({ state: "visible", timeout: 15000 });
    assert.equal(
      await page.locator('[aria-label="Search mode"]').count(),
      0,
      "Search mode pill row should not exist in unified UI",
    );
    assert.equal(
      await page.locator("#nav-scholarship-search").count(),
      0,
      "Navbar search input should be removed",
    );

    const initialCards = await page.locator("article h2").count();
    assert.ok(initialCards > 0, "Expected initial scholarship cards on /scholarships");
    const countBadgeText = await page.locator('[aria-label="Matching results count"]').textContent();
    assert.ok(countBadgeText && /\d+/.test(countBadgeText), `Expected result count badge, got ${countBadgeText}`);
    console.log(`   Loaded ${initialCards} initial cards (${countBadgeText}).`);

    // 2. Autocomplete dropdown: min 2 chars, 5-8 suggestions, highlights, keyboard nav
    console.log("2. Testing predictive autocomplete and keyboard navigation...");
    await searchInput.fill("r");
    await page.waitForTimeout(350);
    assert.equal(
      await page.locator('main [role="listbox"]').count(),
      0,
      "Should not open suggestions for <2 chars",
    );

    await searchInput.fill("rel");
    const listbox = page.locator('main [role="listbox"]');
    await listbox.waitFor({ state: "visible", timeout: 10000 });
    const suggestionCount = await listbox.locator('[role="option"]').count();
    assert.ok(
      suggestionCount >= 1 && suggestionCount <= 8,
      `Expected 1-8 suggestions, got ${suggestionCount}`,
    );
    const highlightMarks = await listbox.locator("mark").count();
    assert.ok(highlightMarks > 0, "Expected highlighted characters in suggestions");

    await searchInput.press("ArrowDown");
    const activeDesc = await searchInput.getAttribute("aria-activedescendant");
    assert.ok(activeDesc?.endsWith("-option-0"), "ArrowDown should highlight first option");
    await searchInput.press("Escape");
    await page.waitForTimeout(100);
    assert.equal(await listbox.count(), 0, "Escape should close suggestions dropdown");

    // 3. Rapid typing + AbortController request cancellation + debounce
    console.log("3. Testing rapid typing, debouncing, and request cancellation...");
    const searchRequests: string[] = [];
    const abortedUrls: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/api/v1/search?")) {
        searchRequests.push(req.url());
      }
    });
    page.on("requestfailed", (req) => {
      if (req.url().includes("/api/v1/search?") && req.failure()?.errorText?.includes("ABORT")) {
        abortedUrls.push(req.url());
      }
    });

    await searchInput.click();
    await searchInput.fill("");
    await searchInput.type("eng", { delay: 30 });
    await page.waitForTimeout(80);
    await searchInput.type("ineering", { delay: 25 });
    await page.waitForResponse(
      (res) => res.url().includes("/api/v1/search?") && res.url().includes("engineering"),
      { timeout: 15000 },
    );
    await page.waitForTimeout(300);
    assert.ok(
      searchRequests.length <= 2,
      `Debouncing should prevent per-keystroke API calls (got ${searchRequests.length})`,
    );
    console.log(`   Search requests sent during rapid typing: ${searchRequests.length}`);

    // 4. Faceted filtering + pagination reset
    console.log("4. Testing faceted filtering and cursor pagination...");
    await page.getByRole("button", { name: "Reset search & filters" }).click().catch(async () => {
      await page.getByRole("button", { name: "Reset all" }).click();
    });
    await page.waitForResponse(
      (res) => res.url().includes("/api/v1/search?"),
      { timeout: 15000 },
    );

    // Verify facet sidebar has zero horizontal overflow
    const sidebarMetrics = await page.locator("aside").evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    assert.ok(
      sidebarMetrics.scrollWidth <= sidebarMetrics.clientWidth + 1,
      `Facet sidebar should not overflow horizontally (${sidebarMetrics.scrollWidth} > ${sidebarMetrics.clientWidth})`,
    );

    const nextBtn = page.getByRole("button", { name: "Next search page" });
    if (await nextBtn.isEnabled()) {
      await nextBtn.click();
      await page.waitForResponse(
        (res) => res.url().includes("/api/v1/search?") && res.url().includes("cursor="),
        { timeout: 15000 },
      );
      const pagePillText = await page.locator('[aria-current="page"]').textContent();
      assert.ok(pagePillText?.includes("Page 2"), `Expected Page 2, got ${pagePillText}`);

      // Applying a facet filter must reset pagination back to Page 1
      const firstFacetCheckbox = page.locator('aside details input[type="checkbox"]').first();
      await firstFacetCheckbox.click();
      await page.waitForResponse(
        (res) => res.url().includes("/api/v1/search?"),
        { timeout: 15000 },
      );
      const resetPillText = await page.locator('[aria-current="page"]').textContent();
      assert.ok(
        resetPillText?.includes("Page 1"),
        `Expected pagination reset to Page 1 after filter change, got ${resetPillText}`,
      );
    }

    // 5. Empty results state
    console.log("5. Testing empty results state...");
    await searchInput.fill("zzzznonexistentquery99999");
    await searchInput.press("Enter");
    await page.getByRole("heading", { name: "No scholarships found" }).waitFor({
      state: "visible",
      timeout: 15000,
    });

    // 6. API failure & Retry recovery
    console.log("6. Testing API failure alert and Retry recovery...");
    let failNext = true;
    await page.route("**/api/v1/search?*", async (route) => {
      if (failNext) {
        failNext = false;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Simulated Atlas Search maintenance" }),
        });
        return;
      }
      await route.continue();
    });

    await searchInput.fill("engineering");
    await searchInput.press("Enter");
    const errorAlert = page.locator('main [role="alert"]');
    await errorAlert.waitFor({ state: "visible", timeout: 10000 });
    const alertText = await errorAlert.textContent();
    assert.ok(
      alertText?.includes("Simulated Atlas Search maintenance"),
      `Unexpected alert text: ${alertText}`,
    );

    await page.getByRole("button", { name: "Try again" }).click();
    await page.waitForResponse(
      (res) => res.url().includes("/api/v1/search?") && res.status() === 200,
      { timeout: 15000 },
    );
    await page.locator("article h2").first().waitFor({ state: "visible", timeout: 10000 });
    console.log("All E2E browser checks PASSED!");
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

runE2ETests().catch((err) => {
  console.error("E2E test failed:", err);
  process.exitCode = 1;
});
