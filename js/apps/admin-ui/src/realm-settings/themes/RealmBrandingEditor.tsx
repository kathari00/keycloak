import { useAlerts } from "@keycloak/keycloak-ui-shared";
import type RealmRepresentation from "@keycloak/keycloak-admin-client/lib/defs/realmRepresentation";
import {
  Alert,
  AlertVariant,
  Button,
  Card,
  CardBody,
  Content,
  Form,
  FormGroup,
  FormSelect,
  FormSelectOption,
  Grid,
  GridItem,
  PageSection,
  Spinner,
  Title,
} from "@patternfly/react-core";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAdminClient } from "../../admin-client";
import { useAccess } from "../../context/access/Access";
import { useRealm } from "../../context/realm-context/RealmContext";
import { fetchWithError } from "../../utils/fetchWithError";
import { getAuthorizationHeaders } from "../../utils/getAuthorizationHeaders";
import { joinPath } from "../../utils/joinPath";
import { SharedBrandingPanel } from "./shared-branding/SharedBrandingPanel";

import {
  applyBrandingTokens,
  BRANDING_FIELDS,
  type Branding,
  readBranding,
} from "./shared-branding/preset";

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

function RealmBrandingForm({
  realmName,
  initialBranding,
  theme,
}: {
  realmName: string;
  initialBranding: Branding;
  theme?: string;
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
  const changed = BRANDING_FIELDS.some(
    (field) => branding[field] !== savedBranding[field],
  );

  const projectBranding = () => {
    const root = frame.current?.contentDocument?.documentElement;
    if (root) applyBrandingTokens(root, branding);
  };

  useEffect(() => {
    const root = frame.current?.contentDocument?.documentElement;
    if (root) applyBrandingTokens(root, branding);
  }, [branding]);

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
            body: JSON.stringify({ page, primaryColor: null }),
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
  }, [adminClient, realmName, theme, page]);

  const save = async () => {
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
      <Card>
        <CardBody>
          <Title headingLevel="h2">{t("quickThemeRealmBranding")}</Title>
          <Content component="p">{t("quickThemeRealmBrandingHelp")}</Content>
          <Grid hasGutter>
            <GridItem span={12}>
              <Form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (changed && !saving) void save();
                }}
              >
                <SharedBrandingPanel
                  branding={branding}
                  onBrandingChange={setBranding}
                  disabled={saving}
                />
                <div>
                  <Button
                    type="submit"
                    data-testid="quick-theme-save"
                    isDisabled={!changed || saving}
                    isLoading={saving}
                  >
                    {t("save")}
                  </Button>
                </div>
              </Form>
            </GridItem>
            <GridItem span={12}>
              <Form onSubmit={(event) => event.preventDefault()}>
                <FormGroup
                  fieldId="quick-theme-page"
                  label={t("quickThemePreviewPage")}
                >
                  <FormSelect
                    id="quick-theme-page"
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
                </FormGroup>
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
                      style={{
                        width: "100%",
                        height: "clamp(340px, 60vh, 560px)",
                        border: 0,
                        pointerEvents: "none",
                      }}
                    />
                  )}
                </div>
              </Form>
            </GridItem>
          </Grid>
        </CardBody>
      </Card>
    </PageSection>
  );
}
