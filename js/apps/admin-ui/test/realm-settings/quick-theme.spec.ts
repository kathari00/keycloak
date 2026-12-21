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

  test("places Theme settings directly above its controls and keeps Save theme focusable", async ({
    page,
  }) => {
    await login(page);
    await goToRealm(page, realmName);
    await goToRealmSettings(page);
    await page.getByTestId("rs-themes-tab").click();

    const toolbar = page.getByRole("group", { name: "Realm login branding" });
    const scenario = toolbar.getByTestId("quick-theme-page");
    const toggle = page.getByTestId("quick-theme-toggle-settings");
    const save = toolbar.getByTestId("quick-theme-save");
    await expect(scenario).toBeVisible();
    await expect(toggle).toBeVisible();
    await expect(save).toHaveAttribute("aria-disabled", "true");
    await expect(save).not.toHaveAttribute("disabled");
    await expect(save).toHaveAccessibleDescription("No changes to save.");

    const toggleBounds = (await toggle.boundingBox())!;
    const toolbarBounds = (await toolbar.boundingBox())!;
    const layout = page.getByTestId("quick-theme-layout");
    const layoutBounds = (await layout.boundingBox())!;
    expect(toolbarBounds.y + toolbarBounds.height).toBeLessThan(toggleBounds.y);
    expect(toggleBounds.y + toggleBounds.height).toBeLessThan(layoutBounds.y);
    await scenario.focus();

    await page.keyboard.press("Tab");
    // Dev mode adds one focusable Reload preview action before Save.
    if (await toolbar.getByTestId("theme-development-reload").isVisible()) {
      await page.keyboard.press("Tab");
    }
    await expect(save).toBeFocused();

    const realmUpdates: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "PUT" &&
        request.url().endsWith(`/admin/realms/${realmName}`)
      ) {
        realmUpdates.push(request.url());
      }
    });
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    await save.dispatchEvent("click");
    expect(realmUpdates).toEqual([]);

    const frame = page.frameLocator('[data-testid="quick-theme-preview"]');
    await expect(frame.locator("#kc-form-login")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("quick-theme-layout")).toBeHidden();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(layout).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(layout).toBeFocused();
  });

  test("separates the Theme JAR generator without discarding the editor draft", async ({
    page,
  }) => {
    test.slow(); // Reloading the direct link boots the admin console a second time.
    await login(page);
    await goToRealm(page, realmName);
    await goToRealmSettings(page);
    await page.getByTestId("rs-themes-tab").click();

    const themes = page.getByTestId("themes-editor-tab");
    const jar = page.getByTestId("themeJar-tab");
    const color = page.getByTestId("quick-theme-hex");
    const download = page.getByRole("button", { name: "Download theme JAR" });

    await expect(themes).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("theme-selection")).toBeVisible();
    await expect(download).toBeHidden();
    await color.fill("#406A4D");

    await jar.click();
    await expect(page).toHaveURL(/\/realm-settings\/themes\/themeJar$/);
    await expect(jar).toHaveAttribute("aria-selected", "true");
    await expect(download).toBeVisible();
    await expect(jar).toBeFocused();
    await expect(color).toBeHidden();

    await themes.click();
    await expect(themes).toHaveAttribute("aria-selected", "true");
    await expect(color).toHaveValue("#406A4D");
    await expect(page.getByTestId("quick-theme-save")).toBeEnabled();

    await jar.click();
    await page.reload();
    await expect(jar).toHaveAttribute("aria-selected", "true", {
      timeout: 30_000,
    });
    await expect(download).toBeVisible();
  });

  test("previews login branding as a draft and saves or removes the realm override", async ({
    page,
  }) => {
    const attribute = "quickTheme.login.primaryColor";
    await login(page);
    await goToRealm(page, realmName);
    await goToRealmSettings(page);
    await page.getByTestId("rs-themes-tab").click();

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

    const status = page.getByText("Unsaved changes", { exact: true });
    const save = page.getByTestId("quick-theme-save");
    await expect(status).toBeHidden();
    const scenarioPosition = await scenario.boundingBox();
    const savePosition = await save.boundingBox();
    await colorInput.fill("#406A4D");
    await expect(status).toBeVisible();
    expect(await scenario.boundingBox()).toEqual(scenarioPosition);
    expect(await save.boundingBox()).toEqual(savePosition);
    await colorInput.fill("");
    await expect(status).toBeHidden();
    expect(await scenario.boundingBox()).toEqual(scenarioPosition);
    expect(await save.boundingBox()).toEqual(savePosition);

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
    ).toBe('"header main"');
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
    const development = await page
      .getByTestId("theme-development-reload")
      .isVisible();
    await scenario.selectOption(development ? "dev:login-otp" : "login-error");
    const previewMarker = development
      ? documentRoot.locator('input[name="otp"]')
      : documentRoot.getByText("Invalid username or password.", {
          exact: true,
        });
    await expect(previewMarker).toBeVisible();
    await scenario.selectOption(
      development ? "dev:login-reset-password" : "reset-password",
    );
    await expect(documentRoot).not.toHaveAttribute(
      "data-test-instance",
      "draft",
    );
    await expect(documentRoot.locator("#kc-reset-password-form")).toBeVisible();
    expect(
      (await adminClient.getRealm(realmName))?.attributes?.[attribute],
    ).toBeUndefined();

    await save.click();
    await expect(save).toBeFocused();
    await expect(save).toHaveAttribute("aria-disabled", "true");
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
