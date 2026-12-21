import { expect, test } from "@playwright/test";
import { v4 as uuid } from "uuid";
import adminClient from "../utils/AdminClient.ts";
import { login } from "../utils/login.ts";
import { goToRealm, goToRealmSettings } from "../utils/sidebar.ts";

test.describe("Realm settings quick theme", () => {
  const realmName = `quick-theme-${uuid()}`;

  test.beforeAll(() =>
    adminClient.createRealm(realmName, {
      loginTheme: "keycloak.v3",
      resetPasswordAllowed: true,
      attributes: { "quick-theme-test.preserve": "true" },
    }),
  );
  test.afterAll(() => adminClient.deleteRealm(realmName));

  test.beforeEach(async () => {
    const enabled = await adminClient.isFeatureEnabled("QUICK_THEME");
    // eslint-disable-next-line playwright/no-skipped-test -- The Quick theme tab only mounts when the server has the feature; CI does not enable it by default.
    test.skip(!enabled, "QUICK_THEME feature is not enabled on this server.");
  });

  test("login page preview loads the login theme stylesheet", async ({
    page,
  }) => {
    await login(page);
    await goToRealm(page, realmName);
    await goToRealmSettings(page);
    await page.getByTestId("rs-themes-tab").click();
    await page.getByTestId("quickTheme-tab").click();

    const stylesheet = page.locator(
      'link[rel="stylesheet"][href$="/login/keycloak.v3/css/styles.css"]',
    );
    await expect(stylesheet).toHaveCount(1);

    const href = await stylesheet.getAttribute("href");
    const response = await page.request.get(new URL(href!, page.url()).href);
    expect(response.status()).toBe(200);

    // Preview uses PatternFly React LoginPage (admin PF6 bundle), not the
    // common theme vendor CSS links that the static HTML preview used to load.
    await expect(page.getByTestId("login-page-preview")).toBeVisible();
    await expect(
      page.locator(".login-preview .pf-v6-c-login__main"),
    ).toBeVisible();
  });

  test("previews login branding as a draft and saves or removes the realm override", async ({
    page,
  }) => {
    const attribute = "quickTheme.login.primaryColor";
    await login(page);
    await goToRealm(page, realmName);
    await goToRealmSettings(page);
    await page.getByTestId("rs-themes-tab").click();
    await page.getByTestId("quickTheme-tab").click();

    const colorInput = page.getByTestId("quick-theme-hex");
    const iframe = page.getByTestId("quick-theme-preview");
    const scenario = page.getByTestId("quick-theme-page");

    await expect(iframe).toBeVisible();
    await expect(iframe).toHaveAttribute("sandbox", "allow-same-origin");
    const documentRoot = page
      .frameLocator('[data-testid="quick-theme-preview"]')
      .locator("html");
    await expect(documentRoot.locator("#kc-form-login")).toBeVisible();
    await documentRoot.evaluate((root) =>
      root.setAttribute("data-test-instance", "draft"),
    );
    const previewRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/quick-theme-preview")) {
        previewRequests.push(request.url());
      }
    });

    await page.getByTestId("quick-theme-layout").selectOption("card");
    await page.getByTestId("quick-theme-layout").selectOption("split");
    await colorInput.fill("#406A4D");
    await expect(documentRoot).toHaveAttribute("data-test-instance", "draft");
    await expect(documentRoot).toHaveAttribute(
      "style",
      /--quickstart-primary-color:\s*#406a4d/i,
    );
    expect(
      await documentRoot.evaluate((root) =>
        root.style.getPropertyValue("--quickstart-layout-areas"),
      ),
    ).toBe('"main header"');
    expect(previewRequests).toHaveLength(0);
    const downloadPromise = page.waitForEvent("download");
    await page.getByTestId("quick-theme-preset-export").click();
    const download = await downloadPromise;
    const exported = await download.createReadStream();
    const pieces: Buffer[] = [];
    for await (const piece of exported) pieces.push(Buffer.from(piece));
    expect(JSON.parse(Buffer.concat(pieces).toString())).toEqual({
      version: 2,
      branding: { primaryColor: "#406A4D", layout: "split" },
    });
    await scenario.selectOption("login-error");
    await expect(documentRoot.locator("#kc-form-login")).toBeVisible();
    await expect(documentRoot).not.toHaveAttribute(
      "data-test-instance",
      "draft",
    );
    await expect(
      documentRoot.getByText("Invalid username or password.", { exact: true }),
    ).toBeVisible();
    await scenario.selectOption("reset-password");
    await expect(
      page
        .frameLocator('[data-testid="quick-theme-preview"]')
        .locator("#kc-reset-password-form"),
    ).toBeVisible();
    expect(
      (await adminClient.getRealm(realmName))?.attributes?.[attribute],
    ).toBeUndefined();

    await page.getByTestId("quick-theme-save").click();
    await expect
      .poll(
        async () =>
          (await adminClient.getRealm(realmName))?.attributes?.[attribute],
      )
      .toBe("#406A4D");
    expect(
      (await adminClient.getRealm(realmName))?.attributes?.[
        "quickTheme.login.layout"
      ],
    ).toBe("split");

    await page.getByTestId("quick-theme-preset-file").setInputFiles({
      name: "theme-default.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ version: 1, primaryColor: null })),
    });
    await page.getByTestId("quick-theme-save").click();
    await expect
      .poll(
        async () =>
          (await adminClient.getRealm(realmName))?.attributes?.[attribute],
      )
      .toBeUndefined();
    expect(
      (await adminClient.getRealm(realmName))?.attributes?.[
        "quickTheme.login.layout"
      ],
    ).toBe("split");
    expect(
      (await adminClient.getRealm(realmName))?.attributes?.[
        "quick-theme-test.preserve"
      ],
    ).toBe("true");
  });
});
