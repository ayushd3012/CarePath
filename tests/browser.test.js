import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { createServer } from "vite";

test("symptom guide supports demo mode, guidance, and clearing entries", async () => {
  const server = await createServer({
    root: process.cwd(),
    server: { host: "127.0.0.1", port: 4173, strictPort: true }
  });
  await server.listen();
  let browser;

  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto("http://127.0.0.1:4173/symptom-guide.html");

    await page.locator("#demo-mode").waitFor({ state: "visible" });
    await page.locator("#demo-mode").click();
    await page.locator("#privacy-acknowledgement").check();
    await page.locator("#continue-to-symptoms").click();

    await page.locator("#symptoms").fill("I have a mild fever and cough");
    await page.locator("#medications").fill("Aspirin");
    await page.locator("#allergies").fill("Penicillin");
    await page.locator("#symptom-form button[type='submit']").click();

    await assert.doesNotReject(async () => {
      await page.locator("#guidance-title").waitFor({ state: "visible" });
    });
    assert.match(await page.locator("#results").innerText(), /Monitor how you.re feeling/i);
    assert.match(await page.locator("#results").innerText(), /not clinically validated/i);
    assert.match(await page.locator("#results").innerText(), /Aspirin/);
    assert.match(await page.locator("#results").innerText(), /Penicillin/);
    assert.match(await page.locator("#results").innerText(), /Questions for a healthcare professional/);
    assert.equal(await page.locator("#results .care-plan-print").isVisible(), true);

    await page.locator("[data-action='clear-check-in']").click();
    await assert.doesNotReject(async () => {
      await page.locator("#personal-form").waitFor({ state: "visible" });
    });
  } finally {
    await browser?.close();
    await server.close();
  }
});
