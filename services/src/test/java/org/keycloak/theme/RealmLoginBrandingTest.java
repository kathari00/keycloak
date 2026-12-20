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

import org.junit.Test;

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
}
