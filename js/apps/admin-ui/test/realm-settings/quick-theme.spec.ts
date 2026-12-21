import { expect, test } from "@playwright/test";
import JSZip from "jszip";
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
    await page.getByTestId("quickTheme-tab").click();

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

  test("reuses the live editor for JAR drafts and preserves archive assets", async ({
    page,
  }) => {
    test.slow();
    await login(page);
    await goToRealm(page, realmName);
    await goToRealmSettings(page);
    await page.getByTestId("rs-themes-tab").click();

    const themes = page.getByTestId("themes-settings-tab");
    const editor = page.getByTestId("quickTheme-tab");
    const jar = page.getByRole("button", { name: "Theme JAR", exact: true });
    const color = page.getByTestId("quick-theme-hex");
    const file = page.getByTestId("theme-jar-file");
    const save = page.getByTestId("quick-theme-save");

    await expect(themes).toHaveAttribute("aria-selected", "true");
    for (const id of ["login", "account", "admin", "email"]) {
      await expect(page.locator(`#kc-${id}-theme`)).toBeVisible();
    }
    await expect(color).toBeHidden();
    await expect(jar).toBeHidden();
    await editor.click();
    await expect(page).toHaveURL(/\/realm-settings\/themes\/quickTheme$/);
    await expect(jar).toBeVisible();
    await expect(file).toBeHidden();
    await expect(page.locator("#kc-login-theme")).toBeHidden();
    await color.fill("#406A4D");
    await themes.click();
    await editor.click();
    await expect(color).toHaveValue("#406A4D");

    const zip = new JSZip();
    zip.file(
      "META-INF/keycloak-themes.json",
      JSON.stringify({
        themes: [{ name: "test-login", types: ["login", "common"] }],
      }),
    );
    zip.file(
      "theme/test-login/login/theme.properties",
      "parent=keycloak.v3\nstyles=css/styles.css\n",
    );
    const logo = "theme/test-login/common/resources/img/logo.png";
    const logoBytes = Buffer.from([1, 2, 3, 4]);
    zip.file(logo, logoBytes);
    zip.file(
      "theme-settings.json",
      JSON.stringify({
        light: { "primary-color--100": "#813346" },
        logo,
      }),
    );

    await jar.click();
    await file.locator('input[type="file"]').setInputFiles({
      name: "theme.jar",
      mimeType: "application/java-archive",
      buffer: await zip.generateAsync({ type: "nodebuffer" }),
    });
    await page.getByTestId("theme-jar-edit").click();
    await expect(editor).toHaveAttribute("aria-selected", "true");
    await expect(jar).toBeFocused();
    await expect(file).toBeHidden();
    await expect(color).toHaveValue("#813346");
    await expect(save).toBeEnabled();
    await color.fill("#235831");
    await jar.click();
    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download JAR with current branding" })
      .click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const exported = await JSZip.loadAsync(Buffer.concat(chunks));
    expect(await exported.file(logo)?.async("nodebuffer")).toEqual(logoBytes);
    expect(
      await exported.file("theme-branding.json")?.async("string"),
    ).toContain("#235831");
    expect(
      await exported
        .file("theme/test-login/login/resources/css/realm-branding.css")
        ?.async("string"),
    ).toContain("--quickstart-primary-color: #235831");
    expect(
      (await adminClient.getRealm(realmName))?.attributes?.[
        "quickTheme.login.primaryColor"
      ],
    ).toBeUndefined();

    await page.reload();
    await expect(editor).toHaveAttribute("aria-selected", "true", {
      timeout: 30_000,
    });
    await expect(file).toBeHidden();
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
