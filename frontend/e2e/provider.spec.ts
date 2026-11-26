import { expect, test } from "@playwright/test";

import {
  addStaff,
  createPatient,
  createVerifiedGrant,
  otpLogin,
  signupOrganization,
  uniquePhone,
} from "./helpers";

const baseURL = "http://localhost:3000";

test("provider registers an organization through the UI", async ({ browser }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto("/");

  const [portal] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("link", { name: /Provider portal/ }).click(),
  ]);
  await portal.waitForLoadState();

  await portal.getByRole("link", { name: "Register" }).click();
  await portal.getByLabel("Organization name").fill("E2E UI Clinic");
  await portal.getByLabel("Organization type").selectOption("clinic");
  await portal.getByLabel("Owner name (optional)").fill("E2E UI Owner");
  await portal.getByLabel("Owner phone").fill(uniquePhone());
  await portal.getByRole("button", { name: "Send verification code" }).click();

  const code = (await portal.getByTestId("demo-code").textContent())?.trim();
  expect(code).toMatch(/^\d{6}$/);
  await portal.getByPlaceholder("123456").fill(code!);
  await portal.getByRole("button", { name: "Verify and create organization" }).click();

  await expect(portal.getByRole("heading", { name: "E2E UI Clinic" })).toBeVisible();
  await context.close();
});

test("clinic owner adds a doctor who can log in", async ({ browser }) => {
  const clinicContext = await browser.newContext({ baseURL });
  await signupOrganization(clinicContext.request);
  const doctorPhone = await addStaff(clinicContext.request, "doctor", "Dr E2E UI");

  const doctorContext = await browser.newContext({ baseURL });
  await otpLogin(doctorContext.request, doctorPhone, "staff_login");
  const page = await doctorContext.newPage();
  await page.goto("/provider");

  await expect(page.getByRole("heading", { name: /E2E clinic Org/ })).toBeVisible();
  await expect(page.getByText(/Dr E2E UI/).first()).toBeVisible();
  await expect(page.getByText(/doctor/).first()).toBeVisible();

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Provider staff login" })).toBeVisible();
  expect(await page.getByTestId("demo-code").count()).toBe(0);
  expect(await page.getByPlaceholder("123456").count()).toBe(0);
  await expect(page.getByLabel("Phone number")).toHaveValue("");

  await clinicContext.close();
  await doctorContext.close();
});

test("provider enters consent code and opens patient in a new tab", async ({ browser }) => {
  const clinicContext = await browser.newContext({ baseURL });
  await signupOrganization(clinicContext.request);
  const doctorPhone = await addStaff(clinicContext.request, "doctor", "Dr E2E Flow");

  const patientContext = await browser.newContext({ baseURL });
  const patient = await createPatient(patientContext.request, "E2E Flow Patient");
  await patientContext.close();

  const doctorContext = await browser.newContext({ baseURL });
  await otpLogin(doctorContext.request, doctorPhone, "staff_login");
  const page = await doctorContext.newPage();
  await page.goto("/provider");

  await expect(page.getByLabel("Access duration")).toHaveValue("30");
  await page.getByLabel("Patient phone").fill(patient.phone);
  await page.getByRole("button", { name: "Send request" }).click();
  const code = (await page.getByTestId("demo-code").textContent())?.trim();
  expect(code).toMatch(/^\d{6}$/);

  await page.getByRole("button", { name: "Enter code" }).click();
  const dialog = page.getByRole("dialog", { name: "Enter consent code" });
  await dialog.getByPlaceholder("123456").fill(code!);

  const [patientTab] = await Promise.all([
    doctorContext.waitForEvent("page"),
    dialog.getByRole("button", { name: "Verify and open patient" }).click(),
  ]);

  await expect.poll(() => patientTab.title()).toBe(patient.name);
  await expect(patientTab.getByRole("heading", { name: patient.name })).toBeVisible();

  await clinicContext.close();
  await doctorContext.close();
});

test("provider can remove patient access", async ({ browser }) => {
  const clinicContext = await browser.newContext({ baseURL });
  await signupOrganization(clinicContext.request);
  const doctorPhone = await addStaff(clinicContext.request, "doctor", "Dr E2E Remove");

  const patientContext = await browser.newContext({ baseURL });
  const patient = await createPatient(patientContext.request, "E2E Remove Patient");

  const doctorContext = await browser.newContext({ baseURL });
  await otpLogin(doctorContext.request, doctorPhone, "staff_login");
  const grant = await createVerifiedGrant(doctorContext.request, patient.phone);

  const page = await doctorContext.newPage();
  await page.goto("/provider");
  await page.getByTestId("grant-card").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("grant-card")).toContainText("revoked");

  const blocked = await doctorContext.request.get(
    `/api/v1/consent/patients/${grant.patientId}`,
  );
  expect(blocked.status()).toBe(403);

  await clinicContext.close();
  await patientContext.close();
  await doctorContext.close();
});

test("provider sees one latest card per patient", async ({ browser }) => {
  const clinicContext = await browser.newContext({ baseURL });
  await signupOrganization(clinicContext.request);
  const doctorPhone = await addStaff(clinicContext.request, "doctor", "Dr E2E Dedupe");

  const patientContext = await browser.newContext({ baseURL });
  const patient = await createPatient(patientContext.request, "E2E Dedupe Patient");

  const doctorContext = await browser.newContext({ baseURL });
  await otpLogin(doctorContext.request, doctorPhone, "staff_login");
  await createVerifiedGrant(doctorContext.request, patient.phone);
  await createVerifiedGrant(doctorContext.request, patient.phone);

  const page = await doctorContext.newPage();
  await page.goto("/provider");

  await expect(page.getByTestId("grant-card")).toHaveCount(1);
  await expect(page.getByTestId("request-card")).toHaveCount(1);

  await clinicContext.close();
  await patientContext.close();
  await doctorContext.close();
});


// Prompt place

