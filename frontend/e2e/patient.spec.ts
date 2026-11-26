import { expect, test } from "@playwright/test";

import {
  createConsentRequest,
  createPatient,
  signupOrganization,
  uniquePhone,
} from "./helpers";

const baseURL = "http://localhost:3000";

test("patient registers and completes onboarding", async ({ browser }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto("/");

  const [portal] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("link", { name: /Patient portal/ }).click(),
  ]);
  await portal.waitForLoadState();

  const phone = uniquePhone();
  await portal.getByLabel("Phone number").fill(phone);
  await portal.getByRole("button", { name: "Send code" }).click();
  const code = (await portal.getByTestId("demo-code").textContent())?.trim();
  expect(code).toMatch(/^\d{6}$/);

  await portal.getByPlaceholder("123456").fill(code!);
  await portal.getByRole("button", { name: "Verify and continue" }).click();

  await expect(portal.getByRole("heading", { name: "Complete your profile" })).toBeVisible();
  await portal.getByLabel("Full name").fill("E2E Onboarded");
  await portal.getByLabel("Date of birth").fill("1990-01-01");
  await portal.getByLabel("Sex").selectOption("male");
  await portal.getByLabel("Blood group").selectOption("O+");
  await portal.getByRole("button", { name: "Save profile" }).click();

  await expect(portal.getByRole("heading", { name: "E2E Onboarded" })).toBeVisible();

  await portal.getByRole("button", { name: "Log out" }).click();
  await expect(portal.getByRole("heading", { name: "Patient login" })).toBeVisible();
  expect(await portal.getByTestId("demo-code").count()).toBe(0);
  expect(await portal.getByPlaceholder("123456").count()).toBe(0);
  await expect(portal.getByLabel("Phone number")).toHaveValue("");

  await context.close();
});

test("patient portal shows a clear notice when a staff session is active", async ({ browser }) => {
  const context = await browser.newContext({ baseURL });
  await signupOrganization(context.request);

  const page = await context.newPage();
  await page.goto("/patient");

  await expect(
    page.getByText("You are signed in as staff in this browser."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Log out and sign in as patient" }).click();

  await expect(page.getByRole("heading", { name: "Patient login" })).toBeVisible();
  await context.close();
});

test("patient nav collapses into a menu on mobile", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  await createPatient(context.request, "E2E Mobile Nav");
  const page = await context.newPage();
  await page.goto("/patient");
  await expect(page.getByRole("heading", { name: "E2E Mobile Nav" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Access" })).toBeHidden();
  await expect(page.getByTestId("patient-menu-logout")).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("link", { name: "Access" })).toBeVisible();
  await expect(page.getByTestId("patient-menu-logout")).toBeVisible();

  await page.getByTestId("patient-menu-logout").click();
  await expect(page.getByRole("heading", { name: "Patient login" })).toBeVisible();

  await context.close();
});

test("patient approves consent from the patient portal", async ({ browser }) => {
  const patientContext = await browser.newContext({ baseURL });
  const clinicContext = await browser.newContext({ baseURL });
  const patient = await createPatient(patientContext.request, "E2E Approver");
  const org = await signupOrganization(clinicContext.request);
  const request = await createConsentRequest(clinicContext.request, patient.phone);

  const page = await patientContext.newPage();
  await page.goto("/patient/access");
  await expect(page.getByRole("heading", { name: "All access" })).toBeVisible();

  const card = page.getByTestId("patient-request-card");
  await card.getByPlaceholder("6-digit code").fill(request.demo_code);
  await card.getByRole("button", { name: "Approve" }).click();

  await expect(page.getByTestId("patient-grant-card")).toBeVisible();
  await expect(page.getByText(org.orgName).first()).toBeVisible();
  await patientContext.close();
  await clinicContext.close();
});
