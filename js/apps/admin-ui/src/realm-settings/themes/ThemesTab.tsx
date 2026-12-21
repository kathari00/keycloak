import type RealmRepresentation from "@keycloak/keycloak-admin-client/lib/defs/realmRepresentation";
import { useEnvironment } from "@keycloak/keycloak-ui-shared";
import { Tab, TabTitleText } from "@patternfly/react-core";
import { useTranslation } from "react-i18next";
import {
  RoutableTabs,
  useRoutableTab,
} from "../../components/routable-tabs/RoutableTabs";
import { useAccess } from "../../context/access/Access";
import { useRealm } from "../../context/realm-context/RealmContext";
import type { Environment } from "../../environment-types";
import useIsFeatureEnabled, { Feature } from "../../utils/useIsFeatureEnabled";
import { ThemesTabType, toThemesTab } from "../routes/ThemesTab";
import { QuickTheme } from "./QuickTheme";
import {
  DevelopmentThemePreview,
  RealmBrandingEditor,
} from "./RealmBrandingEditor";
import { ThemeSettingsTab } from "./ThemeSettings";

type ThemesTabProps = {
  realm: RealmRepresentation;
  save: (realm: RealmRepresentation) => void;
};

export default function ThemesTab({ realm, save }: ThemesTabProps) {
  const { t } = useTranslation();
  const { realm: realmName } = useRealm();
  const isFeatureEnabled = useIsFeatureEnabled();
  const quickThemeEnabled = isFeatureEnabled(Feature.QuickTheme);
  const { environment } = useEnvironment<Environment>();
  const { hasAccess } = useAccess();
  const developmentPreview =
    environment.themePreviewDevMode && hasAccess("manage-realm");

  const param = (tab: ThemesTabType) => ({
    realm: realmName,
    tab,
  });

  const settingsTab = useRoutableTab(toThemesTab(param("settings")));
  const quickThemeTab = useRoutableTab(toThemesTab(param("quickTheme")));
  const themeJarTab = useRoutableTab(toThemesTab(param("themeJar")));
  const themePreviewTab = useRoutableTab(toThemesTab(param("themePreview")));

  if (!quickThemeEnabled && !developmentPreview) {
    return <ThemeSettingsTab realm={realm} save={save} />;
  }

  return (
    <RoutableTabs
      mountOnEnter
      unmountOnExit
      defaultLocation={toThemesTab({
        realm: realmName,
        tab: "settings",
      })}
    >
      <Tab
        id="themes-settings"
        title={<TabTitleText>{t("themes")} </TabTitleText>}
        data-testid="themes-settings-tab"
        {...settingsTab}
      >
        <ThemeSettingsTab realm={realm} save={save} />
      </Tab>
      {quickThemeEnabled && (
        <Tab
          id="quickTheme"
          title={<TabTitleText>{t("quickTheme")}</TabTitleText>}
          data-testid="quickTheme-tab"
          {...quickThemeTab}
        >
          <RealmBrandingEditor realm={realm} />
        </Tab>
      )}
      {developmentPreview && (
        <Tab
          id="themePreview"
          title={<TabTitleText>{t("themeDevelopmentPreview")}</TabTitleText>}
          data-testid="themeDevelopmentPreview-tab"
          {...themePreviewTab}
        >
          <DevelopmentThemePreview theme={realm.loginTheme} />
        </Tab>
      )}
      {quickThemeEnabled && (
        <Tab
          id="themeJar"
          title={<TabTitleText>{t("quickThemeJarTab")}</TabTitleText>}
          data-testid="themeJar-tab"
          {...themeJarTab}
        >
          <QuickTheme realm={realm} />
        </Tab>
      )}
    </RoutableTabs>
  );
}
