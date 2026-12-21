import type RealmRepresentation from "@keycloak/keycloak-admin-client/lib/defs/realmRepresentation";
import { useEnvironment } from "@keycloak/keycloak-ui-shared";
import { ExpandableSection, PageSection } from "@patternfly/react-core";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "react-router-dom";
import { useAccess } from "../../context/access/Access";
import type { Environment } from "../../environment-types";
import useIsFeatureEnabled, { Feature } from "../../utils/useIsFeatureEnabled";
import { QuickTheme } from "./QuickTheme";
import { RealmBrandingEditor } from "./RealmBrandingEditor";
import { ThemeSettingsTab } from "./ThemeSettings";

type ThemesTabProps = {
  realm: RealmRepresentation;
  save: (realm: RealmRepresentation) => void;
};

export default function ThemesTab({ realm, save }: ThemesTabProps) {
  const { t } = useTranslation();
  const isFeatureEnabled = useIsFeatureEnabled();
  const quickThemeEnabled = isFeatureEnabled(Feature.QuickTheme);
  const { environment } = useEnvironment<Environment>();
  const { hasAccess } = useAccess();
  const canManage = hasAccess("manage-realm");
  const development = !!environment.themePreviewDevMode;
  const legacySettings = useMatch("/:realm/realm-settings/themes/settings");
  const legacyJar = useMatch("/:realm/realm-settings/themes/themeJar");
  const [settingsOpen, setSettingsOpen] = useState(!!legacySettings);
  const [jarOpen, setJarOpen] = useState(!!legacyJar);

  if (!canManage || (!quickThemeEnabled && !development)) {
    return <ThemeSettingsTab realm={realm} save={save} />;
  }

  return (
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
      <RealmBrandingEditor realm={realm} development={development} />
      {quickThemeEnabled && (
        <PageSection>
          <ExpandableSection
            toggleText={t("quickThemeJarTab")}
            isExpanded={jarOpen}
            onToggle={(_, expanded) => setJarOpen(expanded)}
            data-testid="theme-jar"
          >
            {jarOpen && <QuickTheme realm={realm} />}
          </ExpandableSection>
        </PageSection>
      )}
    </>
  );
}
