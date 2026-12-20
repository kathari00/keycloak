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
import java.util.regex.Pattern;

import org.keycloak.common.Profile;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.RealmModel;

/**
 * Realm-scoped values for the login CSS token contract, not arbitrary CSS.
 */
public final class RealmLoginBranding {

    public static final String PRIMARY_COLOR_ATTRIBUTE = "quickTheme.login.primaryColor";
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

    public static String stylesheetPath(KeycloakSession session, RealmModel realm) {
        if (!Profile.isFeatureEnabled(Profile.Feature.QUICK_THEME)
                || session.getAttribute(PREVIEW_ATTRIBUTE) != null || realm == null
                || !isPrimaryColor(realm.getAttribute(PRIMARY_COLOR_ATTRIBUTE))) {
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
            return realm == null || !realm.isEnabled() ? null : stylesheet(realm.getAttribute(PRIMARY_COLOR_ATTRIBUTE));
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private static boolean isPrimaryColor(String value) {
        return value != null && HEX_COLOR.matcher(value).matches();
    }

    public static String stylesheet(String primaryColor) {
        if (!isPrimaryColor(primaryColor)) {
            return null;
        }
        int rgb = Integer.parseInt(primaryColor.substring(1), 16);
        double luminance = 0.2126 * linearize((rgb >> 16) & 255) + 0.7152 * linearize((rgb >> 8) & 255)
                + 0.0722 * linearize(rgb & 255);
        // Select the better contrast against black and white for the primary button.
        String foregroundLightness = luminance > Math.sqrt(0.0525) - 0.05 ? "0%" : "100%";
        return """
                :root, :root.pf-v6-theme-dark {
                    --quickstart-primary-color: %1$s;
                    --quickstart-primary-color-light: %1$s;
                    --quickstart-primary-color-dark: %1$s;
                    --quickstart-primary-invert-l: %2$s;
                }
                """.formatted(primaryColor, foregroundLightness);
    }

    private static double linearize(int channel) {
        double srgb = channel / 255.0;
        return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
    }
}
