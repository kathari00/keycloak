/*
 * Copyright 2026 Red Hat, Inc. and/or its affiliates
 * and other contributors as indicated by the @author tags.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

package org.keycloak.theme;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;

import org.keycloak.common.Profile;
import org.keycloak.common.util.Environment;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.RealmModel;

/**
 * Realm-scoped values for the login CSS token contract, not arbitrary CSS.
 */
public final class RealmLoginBranding {

    public static final String PRIMARY_COLOR_ATTRIBUTE = "quickTheme.login.primaryColor";
    private static final String ATTRIBUTE_PREFIX = "quickTheme.login.";
    private static final Set<String> FONTS = Set.of("system-ui", "sans-serif", "serif", "monospace");
    private static final Map<String, String> RADII = Map.of("sharp", "0", "rounded", "8px", "pill", "24px");
    private static final Map<String, String> SHADOWS = Map.of(
            "none", "none", "subtle", "0 2px 8px rgba(0,0,0,0.10)", "strong", "0 8px 32px rgba(0,0,0,0.25)");
    private static final String[] FIELDS = {
        "primaryColor", "secondaryColor", "backgroundColor", "cardRadius", "cardShadow",
        "fontFamily", "headingFontFamily", "layout"
    };
    private static final String RESOURCE_PREFIX = "css/quick-theme/realm-";
    private static final String RESOURCE_SUFFIX = ".css";
    private static final String PREVIEW_ATTRIBUTE = RealmLoginBranding.class.getName() + ".preview";
    private static final Pattern HEX_COLOR = Pattern.compile("#[0-9a-fA-F]{6}");
    private static final Pattern REALM_ID_SEGMENT = Pattern.compile("[a-zA-Z0-9_-]{1,512}");

    private RealmLoginBranding() {
    }

    private record Preview(String primaryColor) {
    }

    public static void setPreviewPrimaryColor(KeycloakSession session, String primaryColor) {
        session.setAttribute(PREVIEW_ATTRIBUTE, new Preview(primaryColor));
    }

    public static void clearPreviewPrimaryColor(KeycloakSession session) {
        session.removeAttribute(PREVIEW_ATTRIBUTE);
    }

    public static String previewStylesheet(KeycloakSession session) {
        Preview preview = session.getAttribute(PREVIEW_ATTRIBUTE, Preview.class);
        return preview == null ? null : stylesheet(preview.primaryColor());
    }

    public static boolean isEnabled() {
        return Profile.isFeatureEnabled(Profile.Feature.QUICK_THEME) || Environment.isDevMode();
    }

    public static String stylesheetPath(KeycloakSession session, RealmModel realm) {
        if (!isEnabled()
                || session.getAttribute(PREVIEW_ATTRIBUTE) != null || realm == null
                || realmStylesheet(realm) == null) {
            return null;
        }
        String id = Base64.getUrlEncoder().withoutPadding().encodeToString(realm.getId().getBytes(StandardCharsets.UTF_8));
        return RESOURCE_PREFIX + id + RESOURCE_SUFFIX;
    }

    public static boolean isStylesheetPath(String path) {
        return path.startsWith(RESOURCE_PREFIX) && path.endsWith(RESOURCE_SUFFIX);
    }

    public static String realmStylesheet(KeycloakSession session, String path) {
        String encodedId = path.substring(RESOURCE_PREFIX.length(), path.length() - RESOURCE_SUFFIX.length());
        if (!REALM_ID_SEGMENT.matcher(encodedId).matches()) {
            return null;
        }
        try {
            byte[] id = Base64.getUrlDecoder().decode(encodedId);
            // Reject non-canonical representations before performing a Realm lookup.
            if (!Base64.getUrlEncoder().withoutPadding().encodeToString(id).equals(encodedId)) {
                return null;
            }
            RealmModel realm = session.realms().getRealm(new String(id, StandardCharsets.UTF_8));
            return realm == null || !realm.isEnabled() ? null : realmStylesheet(realm);
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private static boolean isPrimaryColor(String value) {
        return value != null && HEX_COLOR.matcher(value).matches();
    }

    private static String realmStylesheet(RealmModel realm) {
        return brandingStylesheet(field -> realm.getAttribute(ATTRIBUTE_PREFIX + field));
    }

    /**
     * Render only known, validated values; an unset or unrecognized value leaves theme CSS in control.
     */
    public static String brandingStylesheet(Function<String, String> settings) {
        StringBuilder css = new StringBuilder();
        for (String field : FIELDS) {
            String value = settings.apply(field);
            if (value == null) {
                continue;
            }
            switch (field) {
                case "primaryColor" -> {
                    if (isPrimaryColor(value)) {
                        color(css, "--quickstart-primary-color", value);
                        token(css, "--quickstart-primary-invert-l", foregroundLightness(value));
                    }
                }
                case "secondaryColor" -> color(css, "--quickstart-secondary-color", value);
                case "backgroundColor" -> {
                    if (isPrimaryColor(value)) {
                        color(css, "--quickstart-bg-color", value);
                        token(css, "--quickstart-bg-image", "none");
                        token(css, "--quickstart-bg-invert-l", foregroundLightness(value));
                    }
                }
                case "cardRadius" -> token(css, "--quickstart-border-radius", RADII.get(value));
                case "cardShadow" -> token(css, "--quickstart-card-shadow", SHADOWS.get(value));
                case "fontFamily" -> token(css, "--quickstart-font-family", FONTS.contains(value) ? value : null);
                case "headingFontFamily" -> token(css, "--quickstart-heading-font-family", FONTS.contains(value) ? value : null);
                case "layout" -> layout(css, value);
                default -> { }
            }
        }
        return css.isEmpty() ? null : ":root, :root.pf-v6-theme-dark {\n" + css + "}\n";
    }

    public static String stylesheet(String primaryColor) {
        return brandingStylesheet(field -> "primaryColor".equals(field) ? primaryColor : null);
    }

    private static void color(StringBuilder css, String property, String color) {
        if (isPrimaryColor(color)) {
            token(css, property, color);
            token(css, property + "-light", color);
            token(css, property + "-dark", color);
        }
    }

    private static void token(StringBuilder css, String property, String value) {
        if (value != null) {
            css.append("    ").append(property).append(": ").append(value).append(";\n");
        }
    }

    private static void layout(StringBuilder css, String layout) {
        boolean split = "split".equals(layout);
        if (!split && !"horizontal".equals(layout)) {
            return;
        }
        token(css, "--quickstart-layout-columns", split ? "minmax(0,.88fr) minmax(0,1.12fr)" : "minmax(0,.82fr) minmax(0,1.18fr)");
        token(css, "--quickstart-layout-areas", "\"header main\"");
        token(css, "--quickstart-layout-width", split ? "min(64rem,100% - 3rem)" : "min(61rem,100% - 3rem)");
        token(css, "--quickstart-layout-gap", split ? "0" : "clamp(.75rem,2vw,2rem)");
        token(css, "--quickstart-layout-align", split ? "stretch" : "center");
        token(css, "--quickstart-layout-display", "grid");
        token(css, "--quickstart-layout-brand-padding", split ? "clamp(1.5rem,4vw,3rem)" : "clamp(1.25rem,3vw,2.5rem)");
        token(css, "--quickstart-layout-brand-text", split ? "#fff" : "var(--pf-t--global--text--color--regular)");
        token(css, "--quickstart-layout-panel-spacing", "0");
        token(css, "--quickstart-layout-panel-radius", "0");
        token(css, "--quickstart-layout-panel-shadow", "none");
        token(css, "--quickstart-layout-panel-border", "0");
        token(css, "--quickstart-layout-surface-clip", "hidden");
        token(css, "--quickstart-layout-surface-radius",
                "var(--quickstart-border-radius,var(--pf-t--global--border--radius--large))");
        token(css, "--quickstart-layout-surface-shadow",
                "var(--quickstart-card-shadow,var(--kc-login-card-shadow))");
        if (split) {
            token(css, "--quickstart-layout-brand-background",
                    "color-mix(in srgb,var(--quickstart-primary-color,#0f62fe) 40%,#161616)");
        } else {
            token(css, "--quickstart-layout-panel-background", "transparent");
            token(css, "--quickstart-layout-surface-background",
                    "var(--kc-login-card-background,var(--pf-t--global--background--color--primary--default))");
        }
    }

    private static String foregroundLightness(String primaryColor) {
        int rgb = Integer.parseInt(primaryColor.substring(1), 16);
        double luminance = 0.2126 * linearize((rgb >> 16) & 255) + 0.7152 * linearize((rgb >> 8) & 255)
                + 0.0722 * linearize(rgb & 255);
        return luminance > Math.sqrt(0.0525) - 0.05 ? "0%" : "100%";
    }

    private static double linearize(int channel) {
        double srgb = channel / 255.0;
        return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
    }
}
