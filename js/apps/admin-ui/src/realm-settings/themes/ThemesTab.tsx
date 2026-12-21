import type RealmRepresentation from "@keycloak/keycloak-admin-client/lib/defs/realmRepresentation";
import { useEnvironment } from "@keycloak/keycloak-ui-shared";
import {
  ExpandableSection,
  PageSection,
  Tab,
  TabTitleText,
} from "@patternfly/react-core";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch, useNavigate } from "react-router-dom";
import {
  RoutableTabs,
  useRoutableTab,
} from "../../components/routable-tabs/RoutableTabs";
import { useAccess } from "../../context/access/Access";
import { useRealm } from "../../context/realm-context/RealmContext";
import type { Environment } from "../../environment-types";
import useIsFeatureEnabled, { Feature } from "../../utils/useIsFeatureEnabled";
import { toRealmSettings } from "../routes/RealmSettings";
import { toThemesTab } from "../routes/ThemesTab";
import { readRealmBranding, RealmBrandingEditor } from "./RealmBrandingEditor";
import { ThemeJarPanel } from "./ThemeJarPanel";
import type { ThemeArchive } from "./theme-jar";
import type { Branding } from "./shared-branding/preset";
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
  const isFeatureEnabled = useIsFeatureEnabled();
  const quickThemeEnabled = isFeatureEnabled(Feature.QuickTheme);
  const { environment } = useEnvironment<Environment>();
  const { hasAccess } = useAccess();
  const canManage = hasAccess("manage-realm");
  const development = !!environment.themePreviewDevMode;
  const legacySettings = useMatch("/:realm/realm-settings/themes/settings");
  const jarSelected = useMatch("/:realm/realm-settings/themes/themeJar");
  const navigate = useNavigate();
  const [archive, setArchive] = useState<ThemeArchive>();
  const [imported, setImported] = useState<ThemeArchive>();
  const [draft, setDraft] = useState<Branding>();
  const [importRequest, setImportRequest] = useState<{
    branding: Branding;
    legacy: boolean;
  }>();
  const [settingsOpen, setSettingsOpen] = useState(!!legacySettings);
  const { realm: realmName } = useRealm();
  const themesLocation = toRealmSettings({ realm: realmName, tab: "themes" });
  const themesTab = useRoutableTab(themesLocation);
  const themeJarTab = useRoutableTab(
    toThemesTab({ realm: realmName, tab: "themeJar" }),
  );

  if (!canManage || (!quickThemeEnabled && !development)) {
    return <ThemeSettingsTab realm={realm} save={save} />;
  }

  const themes = (
    <>
      <PageSection>
        <ExpandableSection
          toggleText={t("themeSelection")}
          isExpanded={settingsOpen}
          onToggle={(_, expanded) => setSettingsOpen(expanded)}
          data-testid="theme-selection"
        >
          {settingsOpen && <ThemeSettingsTab realm={realm} save={save} />}
        </ExpandableSection>
      </PageSection>
      <RealmBrandingEditor
        realm={realm}
        development={development}
        imported={importRequest}
        onDraftChange={setDraft}
      />
    </>
  );

  return (
    <RoutableTabs
      defaultLocation={themesLocation}
      aria-label={t("themes")}
      unmountOnExit={false}
    >
      <Tab
        id="themes-editor"
        title={<TabTitleText>{t("themes")}</TabTitleText>}
        data-testid="themes-editor-tab"
        {...themesTab}
      >
        {themes}
      </Tab>
      <Tab
        id="themeJar"
        title={<TabTitleText>{t("quickThemeJarTab")}</TabTitleText>}
        data-testid="themeJar-tab"
        {...themeJarTab}
      >
        {jarSelected && (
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
              void navigate(themesLocation);
            }}
          />
        )}
      </Tab>
    </RoutableTabs>
  );
}
