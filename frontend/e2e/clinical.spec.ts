import { expect, test } from "@playwright/test";

import {
  addStaff,
  createPatient,
  createVerifiedGrant,
  otpLogin,
  signupOrganization,
} from "./helpers";

const baseURL = "http://localhost:3000";

const CONTENT = JSON.stringify({
  medications: [
    {
      name: "Paracetamol",
      dose: "500 mg",
      frequency: "3 times daily",
      duration: "5 days",
      instructions: "After food",
    },
  ],
  tests: ["CBC"],
  advice: "Rest",
  follow_up: "Review after 5 days",
});

test("doctor records a visit and prescription that the patient can print", async ({ browser }) => {
  const clinicContext = await browser.newContext({ baseURL });
  await signupOrganization(clinicContext.request);
  const doctorPhone = await addStaff(clinicContext.request, "doctor", "Dr E2E Clinical");

  const patientContext = await browser.newContext({ baseURL });
  const patient = await createPatient(patientContext.request, "E2E Clinical Patient");

  const doctorContext = await browser.newContext({ baseURL });
  await otpLogin(doctorContext.request, doctorPhone, "staff_login");
  await createVerifiedGrant(doctorContext.request, patient.phone);

  const page = await doctorContext.newPage();
  await page.goto(`/provider/patients/${patient.id}`);

  await page.getByLabel("Chief complaint").fill("Headache");
  await page.getByLabel("Diagnosis", { exact: true }).fill("Migraine");
  await page.getByRole("button", { name: "Add visit" }).click();
  await expect(page.getByText("Headache", { exact: true })).toBeVisible();

  await page.getByLabel("Visit").selectOption({ index: 1 });
  await page.getByLabel("Prescription content (JSON)").fill(CONTENT);
  await page.getByRole("button", { name: "Issue prescription" }).click();
  await expect(page.getByText("Paracetamol")).toBeVisible();

  const patientPage = await patientContext.newPage();
  await patientPage.goto("/patient");
  await expect(patientPage.getByText("Migraine").first()).toBeVisible();

  await patientPage.goto("/patient/prescriptions");
  await patientPage.getByRole("link", { name: "Print" }).first().click();
  await patientPage.waitForURL(/\/print/);
  await expect(
    patientPage.getByRole("heading", { name: "Prescription", exact: true }).first(),
  ).toBeVisible();
  await expect(patientPage.getByText(patient.name).first()).toBeVisible();
  await expect(patientPage.getByText(/Dr\.? E2E Clinical/).first()).toBeVisible();
  await expect(
    patientPage.getByRole("button", { name: "Print prescription" }),
  ).toBeVisible();

  await clinicContext.close();
  await patientContext.close();
  await doctorContext.close();
});

test("reception cannot add a visit", async ({ browser }) => {
  const clinicContext = await browser.newContext({ baseURL });
  await signupOrganization(clinicContext.request);
  const receptionPhone = await addStaff(clinicContext.request, "reception", "E2E Reception");

  const patientContext = await browser.newContext({ baseURL });
  const patient = await createPatient(patientContext.request, "E2E Guard Patient");
  await createVerifiedGrant(clinicContext.request, patient.phone);

  const receptionContext = await browser.newContext({ baseURL });
  await otpLogin(receptionContext.request, receptionPhone, "staff_login");
  const page = await receptionContext.newPage();
  await page.goto(`/provider/patients/${patient.id}`);

  await page.getByLabel("Chief complaint").fill("Blocked");
  await page.getByRole("button", { name: "Add visit" }).click();

  await expect(page.getByText("Insufficient permissions")).toBeVisible();

  await clinicContext.close();
  await patientContext.close();
  await receptionContext.close();
});
