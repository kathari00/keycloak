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
  FormHelperText,
  FormSelect,
  FormSelectOption,
  Grid,
  GridItem,
  HelperText,
  HelperTextItem,
  InputGroup,
  InputGroupItem,
  PageSection,
  Spinner,
  TextInput,
  Title,
} from "@patternfly/react-core";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAdminClient } from "../../admin-client";
import { useAccess } from "../../context/access/Access";
import { useRealm } from "../../context/realm-context/RealmContext";
import { fetchWithError } from "../../utils/fetchWithError";
import { getAuthorizationHeaders } from "../../utils/getAuthorizationHeaders";
import { joinPath } from "../../utils/joinPath";

const primaryColorAttribute = "quickTheme.login.primaryColor";
const hexColor = /^#[0-9a-f]{6}$/i;

const pages = [
  ["login", "quickThemePreviewSignIn"],
  ["login-error", "quickThemePreviewInvalidCredentials"],
  ["reset-password", "quickThemePreviewResetPassword"],
] as const;
type Page = (typeof pages)[number][0];

type Preview =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; html: string };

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
      initialColor={realm.attributes?.[primaryColorAttribute] ?? ""}
    />
  );
}

function RealmBrandingForm({
  realmName,
  initialColor,
}: {
  realmName: string;
  initialColor: string;
}) {
  const { t } = useTranslation();
  const { adminClient } = useAdminClient();
  const { addAlert, addError } = useAlerts();
  const { refresh } = useRealm();
  const [savedColor, setSavedColor] = useState(initialColor);
  const [color, setColor] = useState(initialColor);
  const [page, setPage] = useState<Page>("login");
  const [clientId, setClientId] = useState("");
  const [preview, setPreview] = useState<Preview>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const validColor = color === "" || hexColor.test(color);

  useEffect(() => {
    if (!validColor) return;

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setPreview({ status: "loading" });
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
            body: JSON.stringify({
              page,
              clientId: clientId.trim() || undefined,
              primaryColor: color || null,
            }),
          },
          adminClient.getFetch(),
        );
        const html = await response.text();
        if (!controller.signal.aborted) setPreview({ status: "ready", html });
      } catch {
        if (!controller.signal.aborted) setPreview({ status: "error" });
      }
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [adminClient, realmName, page, clientId, color, validColor]);

  const save = async (value: string) => {
    setSaving(true);
    try {
      // The realm API replaces the supplied attribute map; preserve other keys.
      const current = await adminClient.realms.findOne({ realm: realmName });
      if (!current) throw new Error(t("quickThemeRealmBrandingUnavailable"));
      const attributes = { ...current.attributes };
      if (value) {
        attributes[primaryColorAttribute] = value;
      } else {
        delete attributes[primaryColorAttribute];
      }
      await adminClient.realms.update({ realm: realmName }, { attributes });
      setSavedColor(value);
      setColor(value);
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
            <GridItem md={4}>
              <Form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (validColor && color !== savedColor && !saving) {
                    void save(color);
                  }
                }}
              >
                <FormGroup
                  fieldId="quick-theme-hex"
                  label={t("quickThemePrimaryColor")}
                >
                  <InputGroup>
                    <InputGroupItem isFill>
                      <TextInput
                        id="quick-theme-hex"
                        data-testid="quick-theme-hex"
                        aria-describedby="quick-theme-hex-help"
                        placeholder="#0066CC"
                        value={color}
                        onChange={(_, value) => setColor(value)}
                        validated={validColor ? "default" : "error"}
                        isDisabled={saving}
                      />
                    </InputGroupItem>
                    <InputGroupItem>
                      <input
                        type="color"
                        aria-label={t("quickThemePickPrimaryColor")}
                        disabled={saving}
                        value={hexColor.test(color) ? color : "#0066CC"}
                        onChange={(event) => setColor(event.target.value)}
                      />
                    </InputGroupItem>
                  </InputGroup>
                  <FormHelperText>
                    <HelperText id="quick-theme-hex-help">
                      <HelperTextItem
                        variant={validColor ? "default" : "error"}
                      >
                        {t(
                          validColor
                            ? "quickThemePrimaryColorHelp"
                            : "quickThemePrimaryColorInvalid",
                        )}
                      </HelperTextItem>
                    </HelperText>
                  </FormHelperText>
                </FormGroup>
                <div>
                  <Button
                    type="submit"
                    data-testid="quick-theme-save"
                    isDisabled={!validColor || color === savedColor || saving}
                    isLoading={saving}
                  >
                    {t("save")}
                  </Button>{" "}
                  <Button
                    type="button"
                    variant="link"
                    data-testid="quick-theme-reset"
                    isDisabled={(!savedColor && !color) || saving}
                    onClick={() => {
                      if (savedColor) void save("");
                      else setColor("");
                    }}
                  >
                    {t("quickThemeResetBranding")}
                  </Button>
                </div>
              </Form>
            </GridItem>
            <GridItem md={8}>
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
                <FormGroup
                  fieldId="quick-theme-client"
                  label={t("quickThemePreviewClient")}
                >
                  <TextInput
                    id="quick-theme-client"
                    data-testid="quick-theme-client"
                    placeholder={t("quickThemePreviewClientPlaceholder")}
                    value={clientId}
                    onChange={(_, value) => setClientId(value)}
                  />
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
                  {preview.status === "ready" && (
                    <iframe
                      data-testid="quick-theme-preview"
                      title={t("quickThemePreviewTitle")}
                      sandbox=""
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
