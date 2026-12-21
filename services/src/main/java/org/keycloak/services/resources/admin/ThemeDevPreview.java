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

import java.util.List;
import java.util.Map;

import freemarker.template.TemplateMethodModelEx;
import jakarta.ws.rs.core.Response;
import org.keycloak.forms.login.freemarker.FreeMarkerLoginFormsProvider;
import org.keycloak.forms.login.freemarker.model.LoginBean;

/** Static, inert fixtures for theme development. Never starts an authentication flow. */
final class ThemeDevPreview {

    static final String PREFIX = "dev:";

    public record Entry(String id, String label) {
        String template() {
            return id.substring(PREFIX.length()) + ".ftl";
        }
    }

    private static Entry page(String template, String label) {
        return new Entry(PREFIX + template, label);
    }

    private static final List<Entry> PAGES = List.of(
            page("login", "Sign-in"),
            page("login-username", "Sign-in · username"),
            page("login-password", "Sign-in · password"),
            page("register", "Registration"),
            page("login-verify-email", "Verify email"),
            page("login-reset-password", "Forgot password"),
            page("login-update-password", "Update password"),
            page("login-otp", "One-time code"),
            page("login-config-totp", "Set up one-time codes"),
            page("login-reset-otp", "Reset one-time codes"),
            page("login-recovery-authn-code-input", "Recovery code"),
            page("login-recovery-authn-code-config", "Recovery codes setup"),
            page("webauthn-authenticate", "Security key sign-in"),
            page("webauthn-register", "Set up a security key"),
            page("webauthn-error", "Security key error"),
            page("select-authenticator", "Choose an authenticator"),
            page("login-update-profile", "Update profile"),
            page("update-email", "Update email"),
            page("login-idp-link-confirm", "Link identity provider"),
            page("login-idp-link-confirm-override", "Replace linked identity provider"),
            page("login-idp-link-email", "Verify identity provider link"),
            page("idp-review-user-profile", "Review external profile"),
            page("link-idp-action", "Confirm account linking"),
            page("login-oauth-grant", "Consent"),
            page("login-oauth2-device-verify-user-code", "Device code"),
            page("select-organization", "Choose an organization"),
            page("terms", "Terms and conditions"),
            page("logout-confirm", "Confirm sign-out"),
            page("login-page-expired", "Expired page"),
            page("delete-account-confirm", "Confirm account deletion"),
            page("delete-credential", "Confirm credential removal"),
            page("login-x509-info", "Certificate sign-in"),
            page("info", "Information"),
            page("error", "Error"));

    private ThemeDevPreview() {
    }

    static List<Entry> entries() {
        return PAGES;
    }

    static Entry find(String id) {
        return PAGES.stream().filter(entry -> entry.id().equals(id)).findFirst().orElse(null);
    }

    static Response render(FreeMarkerLoginFormsProvider forms, Entry entry) {
        forms.setAttribute("login", new LoginBean(null));
        switch (entry.template()) {
            case "register.ftl", "login-update-profile.ftl", "idp-review-user-profile.ftl" -> {
                forms.setAttribute("profile", profile("username", "email", "firstName", "lastName"));
                forms.setAttribute("passwordRequired", true);
            }
            case "update-email.ftl" -> forms.setAttribute("profile", profile("email"));
            case "login-verify-email.ftl" -> forms.setAttribute("verifyEmail", "preview@example.test");
            case "login-otp.ftl", "login-reset-otp.ftl" -> {
                var credential = Map.of("id", "preview-device", "userLabel", "Preview device");
                var otp = Map.of("userOtpCredentials", List.of(credential), "selectedCredentialId", "preview-device");
                forms.setAttribute("otpLogin", otp);
                forms.setAttribute("configuredOtpCredentials", otp);
            }
            case "login-config-totp.ftl" -> {
                forms.setAttribute("mode", "manual");
                forms.setAttribute("totp", Map.of(
                        "supportedApplications", List.of("Microsoft Authenticator", "FreeOTP"),
                        "totpSecretEncoded", "PREVIEW-ONLY",
                        "totpSecret", "",
                        "qrUrl", "#",
                        "otpCredentials", List.of(),
                        "policy", Map.of("type", "totp", "digits", 6, "period", 30,
                                "getAlgorithmKey", (TemplateMethodModelEx) args -> "HmacSHA1")));
            }
            case "login-recovery-authn-code-input.ftl" ->
                forms.setAttribute("recoveryAuthnCodesInputBean", Map.of("codeNumber", 1));
            case "login-recovery-authn-code-config.ftl" ->
                forms.setAttribute("recoveryAuthnCodesConfigBean", Map.of(
                        "generatedRecoveryAuthnCodesList", List.of("PREVIEW-01", "PREVIEW-02", "PREVIEW-03"),
                        "generatedRecoveryAuthnCodesAsString", "",
                        "generatedAt", 0));
            case "webauthn-authenticate.ftl", "webauthn-register.ftl" -> {
                forms.setAttribute("challenge", "");
                forms.setAttribute("rpId", "example.test");
                forms.setAttribute("createTimeout", 0);
                forms.setAttribute("isUserIdentified", "false");
                forms.setAttribute("userVerification", "preferred");
                forms.setAttribute("username", "preview");
                forms.setAttribute("userid", "preview");
                forms.setAttribute("rpEntityName", "Theme preview");
                forms.setAttribute("authenticatorAttachment", "not specified");
                forms.setAttribute("requireResidentKey", "not specified");
                forms.setAttribute("residentKey", "preferred");
                forms.setAttribute("userVerificationRequirement", "preferred");
                forms.setAttribute("attestationConveyancePreference", "none");
                forms.setAttribute("signatureAlgorithms", List.of());
                forms.setAttribute("excludeCredentialIds", "");
            }
            case "webauthn-error.ftl" -> forms.setExecution("preview");
            case "select-authenticator.ftl" -> forms.setAttributeMapper(attributes -> {
                TemplateMethodModelEx no = args -> false;
                attributes.put("auth", Map.of(
                        "showUsername", no, "showResetCredentials", no, "showTryAnotherWayLink", no,
                        "authenticationSelections", List.of(
                                Map.of("authExecId", "preview-otp", "displayName", "One-time code",
                                        "helpText", "Use an authenticator app", "iconCssClass", "kcAuthenticatorOTPClass"),
                                Map.of("authExecId", "preview-key", "displayName", "Security key",
                                        "helpText", "Use a security key", "iconCssClass", "kcAuthenticatorWebAuthnClass"))));
                return attributes;
            });
            case "login-idp-link-confirm.ftl", "login-idp-link-confirm-override.ftl", "login-idp-link-email.ftl", "link-idp-action.ftl" -> {
                forms.setAttribute("idpDisplayName", "Example provider");
                forms.setAttribute("brokerContext", Map.of("username", "preview"));
            }
            case "login-oauth-grant.ftl" -> {
                forms.setAttribute("client", Map.of("clientId", "preview", "name", "Example app", "attributes", Map.of()));
                forms.setAttribute("oauth", Map.of("code", "", "clientScopesRequested", List.of(Map.of("consentScreenText", "Basic profile"))));
            }
            case "select-organization.ftl" ->
                forms.setAttribute("user", Map.of("organizations", List.of(Map.of("alias", "example", "name", "Example organization"))));
            case "logout-confirm.ftl" -> forms.setAttribute("logoutConfirm", Map.of("code", "", "skipLink", true));
            case "delete-account-confirm.ftl" -> forms.setAttribute("triggered_from_aia", true);
            case "delete-credential.ftl" -> forms.setAttribute("credentialLabel", "Preview credential");
            case "login-x509-info.ftl" ->
                forms.setAttribute("x509", Map.of("formData", Map.of("subjectDN", "CN=Theme preview", "username", "preview", "isUserEnabled", "true")));
            case "info.ftl" -> forms.setSuccess("Theme preview information");
            case "error.ftl" -> forms.setError("Example login error");
        }
        // createForm supplies the native realm/client, locale, messages and theme resources,
        // without the createResponse branches that can create secrets or session notes.
        return forms.createForm(entry.template());
    }

    private static Map<String, Object> profile(String... fields) {
        return Map.of("attributes", java.util.Arrays.stream(fields).map(field ->
                Map.of("name", field, "displayName", "${" + field + "}", "required", true,
                        "readOnly", false, "multivalued", false,
                        "annotations", Map.of(), "html5DataAnnotations", Map.of())).toList(),
                "html5DataAnnotations", Map.of());
    }
}
