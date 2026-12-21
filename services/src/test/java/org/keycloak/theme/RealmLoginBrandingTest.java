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

import java.util.Map;

import org.junit.Test;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

public class RealmLoginBrandingTest {

    @Test
    public void emitsBothColorModesAndAccessibleForeground() {
        String light = RealmLoginBranding.stylesheet("#FFE600");
        assertTrue(light.contains("--quickstart-primary-color: #FFE600;"));
        assertTrue(light.contains("--quickstart-primary-color-light: #FFE600;"));
        assertTrue(light.contains("--quickstart-primary-color-dark: #FFE600;"));
        assertTrue(light.contains("--quickstart-primary-invert-l: 0%;"));
        assertTrue(RealmLoginBranding.stylesheet("#182a40").contains("--quickstart-primary-invert-l: 100%;"));
    }

    @Test
    public void omitsColorWhenUnsetOrUnsupported() {
        assertNull(RealmLoginBranding.stylesheet(null));
        assertNull(RealmLoginBranding.stylesheet(""));
        assertNull(RealmLoginBranding.stylesheet("red"));
        assertNull(RealmLoginBranding.stylesheet("#ac0"));
        assertNull(RealmLoginBranding.stylesheet("#11111111"));
        assertNull(RealmLoginBranding.stylesheet("#eg1111"));
    }

    @Test
    public void emitsTypedPresentationValuesAndIndependentLayouts() {
        Map<String, String> settings = Map.of("secondaryColor", "#345678", "backgroundColor", "#ededed",
                "cardRadius", "rounded", "cardShadow", "strong", "fontFamily", "system-ui",
                "headingFontFamily", "serif", "layout", "split");
        String css = RealmLoginBranding.brandingStylesheet(settings::get);
        assertTrue(css.contains("--quickstart-secondary-color-dark: #345678;"));
        assertTrue(css.contains("--quickstart-bg-image: none;"));
        assertTrue(css.contains("--quickstart-bg-invert-l: 0%;"));
        assertTrue(css.contains("--quickstart-layout-brand-text: #fff;"));
        assertTrue(css.contains("--quickstart-border-radius: 8px;"));
        assertTrue(css.contains("--quickstart-card-shadow: 0 8px 32px"));
        assertTrue(css.contains("--quickstart-font-family: system-ui;"));
        assertTrue(css.contains("--quickstart-heading-font-family: serif;"));
        assertTrue(css.contains("--quickstart-layout-areas: \"header main\";"));
        assertTrue(css.contains("--quickstart-layout-surface-clip: hidden;"));
        assertTrue(css.contains("--quickstart-layout-panel-spacing: 0;"));
        assertTrue(css.contains("--quickstart-layout-panel-radius: 0;"));
        assertFalse(css.contains("--quickstart-layout-surface-background"));
        String horizontal = RealmLoginBranding.brandingStylesheet(Map.of("layout", "horizontal")::get);
        assertTrue(horizontal.contains("--quickstart-layout-surface-background:"));
        assertTrue(horizontal.contains("--quickstart-layout-panel-background: transparent;"));
        assertFalse(horizontal.contains("--quickstart-layout-brand-background"));
        assertTrue(RealmLoginBranding.brandingStylesheet(Map.of("layout", "horizontal")::get)
                .contains("--quickstart-layout-areas: \"header main\";"));
        assertNull(RealmLoginBranding.brandingStylesheet(Map.of("layout", "card")::get));
    }

    @Test
    public void unsupportedValuesLeaveNativeStyling() {
        assertNull(RealmLoginBranding.brandingStylesheet(Map.of("secondaryColor", "green", "cardRadius", "12px",
                "cardShadow", "default", "fontFamily", "Open Sans", "layout", "vertical")::get));
    }
}
