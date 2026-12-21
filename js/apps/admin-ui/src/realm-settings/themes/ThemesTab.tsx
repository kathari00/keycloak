import type RealmRepresentation from "@keycloak/keycloak-admin-client/lib/defs/realmRepresentation";
import { useEnvironment } from "@keycloak/keycloak-ui-shared";
import {
  ExpandableSection,
  PageSection,
  Tab,
  TabTitleText,
} from "@patternfly/react-core";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "react-router-dom";
import {
  RoutableTabs,
  useRoutableTab,
} from "../../components/routable-tabs/RoutableTabs";
import { useAccess } from "../../context/access/Access";
import { useRealm } from "../../context/realm-context/RealmContext";
import type { Environment } from "../../environment-types";
import useIsFeatureEnabled, { Feature } from "../../utils/useIsFeatureEnabled";
import { toThemesTab } from "../routes/ThemesTab";
import { readRealmBranding, RealmBrandingEditor } from "./RealmBrandingEditor";
import type { Branding } from "./shared-branding/preset";
import type { ThemeArchive } from "./theme-jar";
import { ThemeJarPanel } from "./ThemeJarPanel";
import { ThemeSettingsTab } from "./ThemeSettings";

type ThemesTabProps = {
  realm: RealmRepresentation;
  save: (realm: RealmRepresentation) => void;
};

export default function ThemesTab(props: ThemesTabProps) {
  return <RealmThemesTab key={props.realm.realm} {...props} />;
}

function RealmThemesTab({ realm, save }: ThemesTabProps) {
  const { t } = useTranslation();
  const { realm: realmName } = useRealm();
  const { hasAccess } = useAccess();
  const { environment } = useEnvironment<Environment>();
  const development = !!environment.themePreviewDevMode;
  const quickThemeEnabled = useIsFeatureEnabled()(Feature.QuickTheme);
  const oldJarPath = useMatch("/:realm/realm-settings/themes/themeJar");
  const oldPreviewPath = useMatch("/:realm/realm-settings/themes/themePreview");
  const quickPath = useMatch("/:realm/realm-settings/themes/quickTheme");
  const quickSelected = !!(quickPath || oldJarPath || oldPreviewPath);
  const settingsLocation = toThemesTab({ realm: realmName, tab: "settings" });
  const quickThemeLocation = toThemesTab({
    realm: realmName,
    tab: "quickTheme",
  });
  const settingsTab = useRoutableTab(settingsLocation);
  const quickThemeTab = useRoutableTab(quickThemeLocation);

  const fileToggleId = useId();
  const [filesOpen, setFilesOpen] = useState(!!oldJarPath);
  const [archive, setArchive] = useState<ThemeArchive>();
  const [imported, setImported] = useState<ThemeArchive>();
  const [draft, setDraft] = useState<Branding>();
  const [importRequest, setImportRequest] = useState<{
    branding: Branding;
    legacy: boolean;
  }>();

  if (!hasAccess("manage-realm") || (!quickThemeEnabled && !development)) {
    return <ThemeSettingsTab realm={realm} save={save} />;
  }

  return (
    <RoutableTabs
      defaultLocation={quickSelected ? quickThemeLocation : settingsLocation}
      aria-label={t("themes")}
      unmountOnExit={false}
    >
      <Tab
        id="themes-settings"
        title={<TabTitleText>{t("themes")}</TabTitleText>}
        data-testid="themes-settings-tab"
        {...settingsTab}
      >
        {!quickSelected && <ThemeSettingsTab realm={realm} save={save} />}
      </Tab>
      <Tab
        id="quickTheme"
        title={<TabTitleText>{t("quickTheme")}</TabTitleText>}
        data-testid="quickTheme-tab"
        {...quickThemeTab}
      >
        <PageSection>
          <ExpandableSection
            toggleId={fileToggleId}
            toggleText={t("quickThemeJarTab")}
            isExpanded={filesOpen}
            onToggle={(_, expanded) => setFilesOpen(expanded)}
            data-testid="theme-jar-section"
          >
            {filesOpen && (
              <ThemeJarPanel
                realmName={realmName}
                draft={draft ?? readRealmBranding(realm)}
                archive={archive}
                editingArchive={archive !== undefined && archive === imported}
                onArchiveChange={setArchive}
                onEdit={(selected) => {
                  if (!selected.branding) return;
                  setImported(selected);
                  setImportRequest({
                    branding: selected.branding,
                    legacy: selected.legacy,
                  });
                  document.getElementById(fileToggleId)?.focus();
                  setFilesOpen(false);
                }}
              />
            )}
          </ExpandableSection>
        </PageSection>
        <RealmBrandingEditor
          realm={realm}
          development={development}
          imported={importRequest}
          onDraftChange={setDraft}
        />
      </Tab>
    </RoutableTabs>
  );
}
