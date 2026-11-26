import { expect, test } from "@playwright/test";

const baseURL = "http://localhost:3000";

test("front page feature rail advances", async ({ browser }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto("/");

  await expect(page.getByText("Phone OTP login")).toBeVisible();
  await page.getByRole("button", { name: "Next feature" }).click();
  await expect(page.getByText("Patient-controlled consent")).toBeVisible();
  await expect(page.getByText("01 / 06")).toHaveCount(0);

  await context.close();
});
