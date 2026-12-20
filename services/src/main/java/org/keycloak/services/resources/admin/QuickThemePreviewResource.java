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

import java.net.URI;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import org.keycloak.forms.login.LoginFormsPages;
import org.keycloak.forms.login.freemarker.FreeMarkerLoginFormsProvider;
import org.keycloak.models.ClientModel;
import org.keycloak.models.KeycloakSession;
import org.keycloak.services.messages.Messages;
import org.keycloak.services.resources.admin.fgap.AdminPermissionEvaluator;
import org.keycloak.theme.RealmLoginBranding;

public final class QuickThemePreviewResource {

    private static final Pattern HEAD_END = Pattern.compile("</head\\s*>", Pattern.CASE_INSENSITIVE);
    private static final String PREVIEW_POLICY = "sandbox; default-src 'none'; script-src 'none'; form-action 'none'; "
            + "style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; frame-ancestors 'self'";
    private final KeycloakSession session;
    private final AdminPermissionEvaluator auth;

    QuickThemePreviewResource(KeycloakSession session, AdminPermissionEvaluator auth) {
        this.session = session;
        this.auth = auth;
    }

    /**
     * Render one known screen using the installed theme and a synthetic UI state.
     * There is no authentication session, form submission, or change to the realm.
     */
    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    @Produces(MediaType.TEXT_HTML)
    public Response render(Map<String, String> request) {
        auth.realm().requireViewRealm();
        if (request == null || request.get("page") == null) {
            throw new BadRequestException("Select a login preview state");
        }
        LoginFormsPages page = switch (request.get("page")) {
            case "login", "login-error" -> LoginFormsPages.LOGIN;
            case "reset-password" -> LoginFormsPages.LOGIN_RESET_PASSWORD;
            default -> throw new BadRequestException("Unknown login preview state");
        };

        String color = request.get("primaryColor");
        if (!request.containsKey("primaryColor")) {
            color = session.getContext().getRealm().getAttribute(RealmLoginBranding.PRIMARY_COLOR_ATTRIBUTE);
        }
        String css = RealmLoginBranding.stylesheet(color);
        if (request.containsKey("primaryColor") && color != null && !color.isEmpty() && css == null) {
            throw new BadRequestException("Enter a hexadecimal color");
        }

        ClientModel client = null;
        String clientId = request.get("clientId");
        if (clientId != null && !clientId.isBlank()) {
            client = session.getContext().getRealm().getClientByClientId(clientId);
            if (client == null) {
                throw new NotFoundException("Client not found in this realm");
            }
            auth.clients().requireView(client);
        }

        ClientModel previousClient = session.getContext().getClient();
        session.getContext().setClient(client);
        RealmLoginBranding.setPreviewPrimaryColor(session, null);
        try {
            PreviewForms forms = new PreviewForms(session);
            if ("login-error".equals(request.get("page"))) {
                forms.setError(Messages.INVALID_USER);
            }
            try (Response rendered = forms.render(page)) {
                if (rendered.getStatus() != 200 || !(rendered.getEntity() instanceof String html)) {
                    return Response.status(Response.Status.UNPROCESSABLE_ENTITY)
                            .entity("This installed theme could not render the selected preview without a login session.").type(MediaType.TEXT_PLAIN).build();
                }
                if (css != null) {
                    Matcher head = HEAD_END.matcher(html);
                    if (!head.find()) {
                        return Response.status(Response.Status.UNPROCESSABLE_ENTITY)
                                .entity("This theme has no head element for the draft stylesheet.").type(MediaType.TEXT_PLAIN).build();
                    }
                    html = html.substring(0, head.start()) + "<style>" + css + "</style>" + html.substring(head.start());
                }
                return Response.ok(html, MediaType.TEXT_HTML_TYPE)
                        .header(HttpHeaders.CACHE_CONTROL, "no-store")
                        .header("Content-Security-Policy", PREVIEW_POLICY)
                        .build();
            }
        } finally {
            RealmLoginBranding.clearPreviewPrimaryColor(session);
            session.getContext().setClient(previousClient);
        }
    }

    private static final class PreviewForms extends FreeMarkerLoginFormsProvider {
        private PreviewForms(KeycloakSession session) {
            super(session);
            setDetachedAuthSession();
            setActionUri(URI.create("#"));
        }

        private Response render(LoginFormsPages page) {
            return createResponse(page);
        }
    }
}
