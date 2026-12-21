/*
 * Copyright 2016 Red Hat, Inc. and/or its affiliates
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
package org.keycloak.services.resources.admin;

import java.util.HashSet;

import org.junit.Test;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

public class ThemeDevPreviewTest {

    @Test
    public void catalogContainsUniqueFixedTemplateNames() {
        var ids = new HashSet<String>();
        for (var entry : ThemeDevPreview.entries()) {
            assertTrue(ids.add(entry.id()));
            assertTrue(entry.template().matches("[a-z0-9-]+\\.ftl"));
            assertEquals(entry, ThemeDevPreview.find(entry.id()));
        }
        assertNotNull(ThemeDevPreview.find("dev:login"));
        assertNotNull(ThemeDevPreview.find("dev:login-otp"));
    }

    @Test
    public void rejectsPathsAndUnlistedTemplates() {
        assertNull(ThemeDevPreview.find("dev:../login"));
        assertNull(ThemeDevPreview.find("dev:login.ftl"));
        assertNull(ThemeDevPreview.find("dev:template"));
        assertNull(ThemeDevPreview.find("login"));
    }
}
