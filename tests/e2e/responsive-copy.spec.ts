import { test, expect } from "@playwright/test";

const views = ["today", "path", "course", "play", "pixy", "openings", "visualize", "endgames", "blunders", "masters", "settings"];

for (const language of ["en", "fr", "nl", "zh"]) {
  test(`${language}: navigation and buttons contain translated text at desktop and mobile sizes`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/");
    await page.locator('.navigation [data-view="settings"]').click();
    await page.locator("#language-select").selectOption(language);
    await page.locator("#setting-reduce-motion").check();

    for (const large of [false, true]) {
      await page.locator("#setting-large-text").setChecked(large);
      // Mono is the wider reading option. Navigation and action text use the
      // same UI face with either reading font.
      await page.locator("#typography-select").selectOption(large ? "mono" : "fraunces");
      for (const width of [1440, 1024, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        for (const view of views) {
          await page.locator(`.navigation [data-view="${view}"]`).click();
          if (view === "course" && await page.locator("#course-start").isVisible()) {
            await page.locator("#course-start").click();
          }
          const problems = await page.evaluate(() => {
            const issues: string[] = [];
            const nav = document.querySelector<HTMLElement>(".navigation")!;
            if (innerWidth > 980 && nav.scrollWidth > nav.clientWidth + 1) issues.push("sidebar overflow");
            if (document.documentElement.scrollWidth > innerWidth + 1) issues.push("page overflow");
            for (const select of document.querySelectorAll<HTMLSelectElement>(".field-row > select")) {
              const value = select.nextElementSibling as HTMLElement | null;
              const box = select.getBoundingClientRect();
              if (!box.width || !box.height) continue;
              if (box.height < 44 || box.right > innerWidth + 1 || box.left < -1) issues.push(select.id + " outside viewport or too short");
              if (value?.textContent !== select.selectedOptions[0].label) issues.push(select.id + " mismatched label");
              if (!value || value.scrollWidth > value.clientWidth + 1 || value.scrollHeight > box.height + 1) issues.push(select.id + " clipped");
            }
            for (const control of document.querySelectorAll<HTMLElement>(".nav-link, .btn, .subtab, .alternative-tab, .bank-item, .move-chip, .line-move, #quiet-art, .guide-close")) {
              const box = control.getBoundingClientRect();
              if (!box.width || !box.height) continue;
              const label = (control.textContent || "").trim();
              if (control.scrollWidth > control.clientWidth + 1 || control.scrollHeight > control.clientHeight + 1) issues.push(`clipped control: ${label}`);
              const range = document.createRange();
              range.selectNodeContents(control);
              const text = range.getBoundingClientRect();
              if (text.width && (text.left < box.left - 1 || text.right > box.right + 1 || text.bottom > box.bottom + 1)) issues.push(`label outside control: ${label}`);
              if (control.matches(".btn, .subtab") && box.height < 43) issues.push(`short action: ${label}`);
              if (!control.matches(".nav-link") && (box.right > innerWidth + 1 || box.left < -1)) issues.push(`action outside viewport: ${label}`);
            }
            return issues;
          });
          expect(problems, `${language}, ${width}px, large=${large}, ${view}`).toEqual([]);
        }
      }
    }
  });
}
