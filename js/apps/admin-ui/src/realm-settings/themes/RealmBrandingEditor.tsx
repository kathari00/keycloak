import { useAlerts } from "@keycloak/keycloak-ui-shared";
import type RealmRepresentation from "@keycloak/keycloak-admin-client/lib/defs/realmRepresentation";
import {
  Alert,
  AlertVariant,
  Button,
  FormSelect,
  FormSelectOption,
  Label,
  PageSection,
  Panel,
  PanelMain,
  PanelMainBody,
  Spinner,
  Toolbar,
  ToolbarContent,
  ToolbarGroup,
  ToolbarItem,
} from "@patternfly/react-core";
import { RhUiSidebarIcon } from "@patternfly/react-icons";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAdminClient } from "../../admin-client";
import { useAccess } from "../../context/access/Access";
import { useRealm } from "../../context/realm-context/RealmContext";
import { fetchWithError } from "../../utils/fetchWithError";
import { getAuthorizationHeaders } from "../../utils/getAuthorizationHeaders";
import { joinPath } from "../../utils/joinPath";
import "./realm-branding-editor.css";
import { SharedBrandingPanel } from "./shared-branding/SharedBrandingPanel";

import {
  applyBrandingTokens,
  BRANDING_FIELDS,
  type Branding,
  readBranding,
} from "./shared-branding/preset";

// Fit a consistent desktop preview beside the controls without limiting it to
// the sidebar's available width. On narrow screens show the responsive login.
const DESKTOP_PREVIEW_WIDTH = 1280;
const MIN_SCALED_PREVIEW_WIDTH = 720;

const attributePrefix = "quickTheme.login.";

const pages = [
  ["login", "quickThemePreviewSignIn"],
  ["login-error", "quickThemePreviewInvalidCredentials"],
  ["reset-password", "quickThemePreviewResetPassword"],
] as const;
type Page = (typeof pages)[number][0];

type Preview = {
  status: "loading" | "error" | "ready";
  html?: string;
};

export function RealmBrandingEditor({ realm }: { realm: RealmRepresentation }) {
  const { hasAccess } = useAccess();
  const { realm: realmName } = useRealm();

  if (!hasAccess("manage-realm") || realm.realm !== realmName) {
    return null;
  }

  return (
    <RealmBrandingForm
      key={realmName}
      realmName={realmName}
      theme={realm.loginTheme}
      initialBranding={readBranding(
        Object.fromEntries(
          BRANDING_FIELDS.map((field) => [
            field,
            realm.attributes?.[attributePrefix + field],
          ]).filter(([, value]) => value !== undefined),
        ),
      )}
    />
  );
}

export function ClientLoginThemePreview({
  clientId,
  loginTheme,
}: {
  clientId: string;
  loginTheme?: string;
}) {
  const { realm: realmName } = useRealm();

  return (
    <RealmBrandingForm
      key={`${realmName}:${clientId}`}
      realmName={realmName}
      clientId={clientId}
      theme={loginTheme}
      initialBranding={{}}
    />
  );
}

function RealmBrandingForm({
  realmName,
  initialBranding,
  theme,
  clientId,
}: {
  realmName: string;
  initialBranding: Branding;
  theme?: string;
  clientId?: string;
}) {
  const { t } = useTranslation();
  const { adminClient } = useAdminClient();
  const { addAlert, addError } = useAlerts();
  const { refresh } = useRealm();
  const [savedBranding, setSavedBranding] = useState(initialBranding);
  const [branding, setBranding] = useState(initialBranding);
  const [page, setPage] = useState<Page>("login");
  const [preview, setPreview] = useState<Preview>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(
    () => window.matchMedia("(min-width: 62rem)").matches,
  );
  const sidebarId = useId();
  const [stageWidth, setStageWidth] = useState(0);
  const fitDesktop =
    stageWidth >= MIN_SCALED_PREVIEW_WIDTH &&
    stageWidth < DESKTOP_PREVIEW_WIDTH;
  const scale = fitDesktop ? stageWidth / DESKTOP_PREVIEW_WIDTH : 1;

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setStageWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const readOnly = clientId !== undefined;
  const changed =
    !readOnly &&
    BRANDING_FIELDS.some((field) => branding[field] !== savedBranding[field]);

  const projectBranding = () => {
    const root = frame.current?.contentDocument?.documentElement;
    if (!readOnly && root) applyBrandingTokens(root, branding);
  };

  useEffect(() => {
    const root = frame.current?.contentDocument?.documentElement;
    if (!readOnly && root) applyBrandingTokens(root, branding);
  }, [branding, readOnly]);

  useEffect(() => {
    const controller = new AbortController();
    const loadPreview = async () => {
      setPreview((current) => ({ ...current, status: "loading" }));
      try {
        const response = await fetchWithError(
          joinPath(
            adminClient.baseUrl,
            `admin/realms/${encodeURIComponent(realmName)}/quick-theme-preview`,
          ),
          {
            method: "POST",
            signal: controller.signal,
            headers: {
              "Content-Type": "application/json",
              ...getAuthorizationHeaders(await adminClient.getAccessToken()),
            },
            body: JSON.stringify(
              readOnly ? { page, clientId } : { page, primaryColor: null },
            ),
          },
          adminClient.getFetch(),
        );
        const html = await response.text();
        if (!controller.signal.aborted) setPreview({ status: "ready", html });
      } catch {
        if (!controller.signal.aborted) {
          setPreview((current) => ({ ...current, status: "error" }));
        }
      }
    };
    void loadPreview();
    return () => controller.abort();
  }, [adminClient, realmName, theme, page, clientId, readOnly]);

  const save = async () => {
    if (readOnly || !changed || saving) return;
    setSaving(true);
    try {
      // The realm API replaces the supplied attribute map; preserve other keys.
      const current = await adminClient.realms.findOne({ realm: realmName });
      if (!current) throw new Error(t("quickThemeRealmBrandingUnavailable"));
      const attributes = { ...current.attributes };
      for (const field of BRANDING_FIELDS) {
        const value = branding[field];
        if (value === undefined) delete attributes[attributePrefix + field];
        else attributes[attributePrefix + field] = value;
      }
      await adminClient.realms.update({ realm: realmName }, { attributes });
      setSavedBranding(branding);
      refresh();
      addAlert(t("quickThemeRealmBrandingSaved"), AlertVariant.success);
    } catch (error) {
      addError("quickThemeRealmBrandingSaveError", error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageSection data-testid="quick-theme-branding">
      <div className="kc-realm-branding">
        <Toolbar
          aria-label={t(
            readOnly ? "quickThemeClientPreview" : "quickThemeRealmBranding",
          )}
          role="group"
          className="kc-realm-branding__toolbar"
          inset={{ default: "insetNone" }}
        >
          <ToolbarContent>
            <ToolbarGroup
              flexGrow={{ default: "flexGrow" }}
              gap={{ default: "gapSm" }}
              className="kc-realm-branding__toolbar-fields"
            >
              {!readOnly && (
                <ToolbarItem>
                  <Button
                    variant="secondary"
                    icon={<RhUiSidebarIcon />}
                    isClicked={sidebarOpen}
                    aria-expanded={sidebarOpen}
                    aria-controls={sidebarId}
                    onClick={() => setSidebarOpen((open) => !open)}
                    data-testid="quick-theme-toggle-settings"
                  >
                    {t("quickThemeSettings")}
                  </Button>
                </ToolbarItem>
              )}
              <ToolbarItem flexGrow={{ default: "flexGrow" }}>
                <FormSelect
                  aria-label={t("quickThemePreviewPage")}
                  data-testid="quick-theme-page"
                  value={page}
                  onChange={(_, value) => setPage(value as Page)}
                >
                  {pages.map(([value, label]) => (
                    <FormSelectOption
                      key={value}
                      value={value}
                      label={t(label)}
                    />
                  ))}
                </FormSelect>
              </ToolbarItem>
            </ToolbarGroup>
            {!readOnly && (
              <ToolbarGroup
                align={{ default: "alignEnd" }}
                gap={{ default: "gapSm" }}
              >
                {changed && (
                  <ToolbarItem>
                    <Label isCompact color="orange">
                      {t("quickThemeUnsaved")}
                    </Label>
                  </ToolbarItem>
                )}
                <ToolbarItem>
                  <Button
                    data-testid="quick-theme-save"
                    isDisabled={!changed || saving}
                    isLoading={saving}
                    onClick={() => void save()}
                  >
                    {t("quickThemeSaveBranding")}
                  </Button>
                </ToolbarItem>
              </ToolbarGroup>
            )}
          </ToolbarContent>
        </Toolbar>
        <div className="kc-realm-branding__workspace">
          {!readOnly && (
            <aside
              id={sidebarId}
              hidden={!sidebarOpen}
              aria-label={t("quickThemeSettings")}
              className="kc-realm-branding__sidebar"
            >
              <Panel variant="bordered">
                <PanelMain>
                  <PanelMainBody>
                    <SharedBrandingPanel
                      branding={branding}
                      onBrandingChange={setBranding}
                      disabled={saving}
                    />
                  </PanelMainBody>
                </PanelMain>
              </Panel>
            </aside>
          )}
          <div className="kc-realm-branding__preview">
            <div aria-live="polite">
              {preview.status === "loading" && (
                <Spinner aria-label={t("spinnerLoading")} />
              )}
              {preview.status === "error" && (
                <Alert
                  isInline
                  variant="danger"
                  title={t("quickThemePreviewError")}
                />
              )}
            </div>
            <div
              ref={stage}
              className="kc-realm-branding__stage"
              hidden={!preview.html}
            >
              {preview.html && (
                <iframe
                  data-testid="quick-theme-preview"
                  title={t("quickThemePreviewTitle")}
                  ref={frame}
                  onLoad={projectBranding}
                  sandbox="allow-same-origin"
                  tabIndex={-1}
                  referrerPolicy="no-referrer"
                  srcDoc={preview.html}
                  style={
                    fitDesktop
                      ? {
                          width: DESKTOP_PREVIEW_WIDTH,
                          height: `${100 / scale}%`,
                          transform: `scale(${scale})`,
                        }
                      : undefined
                  }
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </PageSection>
  );
}
