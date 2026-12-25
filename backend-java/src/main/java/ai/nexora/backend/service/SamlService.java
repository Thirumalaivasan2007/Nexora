package ai.nexora.backend.service;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.UUID;
import java.util.zip.Deflater;
import java.util.zip.DeflaterOutputStream;
import javax.xml.XMLConstants;
import javax.xml.crypto.dsig.XMLSignature;
import javax.xml.crypto.dsig.XMLSignatureFactory;
import javax.xml.crypto.dsig.dom.DOMValidateContext;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import org.springframework.stereotype.Service;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

/**
 * Pure Java 21 SAML 2.0 Service Provider metadata generator, AuthnRequest builder,
 * and XMLDSig assertion validator using built-in JDK java.xml.crypto.
 */
@Service
public class SamlService {

    public record SamlProfile(String email, String displayName, String nameId) {}

    public String buildMetadataXml(String baseUrl) {
        String entityId = baseUrl + "/api/auth/saml/metadata";
        String acsUrl = baseUrl + "/api/auth/saml/callback";
        return """
                <?xml version="1.0"?>
                <md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="%s">
                  <md:SPSSODescriptor AuthnRequestsSigned="false" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
                    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>
                    <md:AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="%s" index="1" isDefault="true"/>
                  </md:SPSSODescriptor>
                </md:EntityDescriptor>
                """.formatted(escapeXml(entityId), escapeXml(acsUrl));
    }

    public String buildAuthorizeUrl(String ssoUrl, String baseUrl, String relayState) throws Exception {
        String id = "_" + UUID.randomUUID().toString().replace("-", "");
        String issueInstant = DateTimeFormatter.ISO_INSTANT.format(Instant.now());
        String issuer = baseUrl + "/api/auth/saml/metadata";
        String acsUrl = baseUrl + "/api/auth/saml/callback";

        String xml = """
                <samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="%s" Version="2.0" IssueInstant="%s" Destination="%s" AssertionConsumerServiceURL="%s" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST">
                  <saml:Issuer>%s</saml:Issuer>
                  <samlp:NameIDPolicy Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress" AllowCreate="true"/>
                </samlp:AuthnRequest>
                """.formatted(id, issueInstant, escapeXml(ssoUrl), escapeXml(acsUrl), escapeXml(issuer));

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (DeflaterOutputStream dos = new DeflaterOutputStream(baos, new Deflater(Deflater.DEFAULT_COMPRESSION, true))) {
            dos.write(xml.getBytes(StandardCharsets.UTF_8));
        }
        String samlRequest = Base64.getEncoder().encodeToString(baos.toByteArray());
        String sep = ssoUrl.contains("?") ? "&" : "?";
        return ssoUrl + sep + "SAMLRequest=" + URLEncoder.encode(samlRequest, StandardCharsets.UTF_8)
                + "&RelayState=" + URLEncoder.encode(relayState, StandardCharsets.UTF_8);
    }

    public SamlProfile validatePostResponse(String samlResponseBase64, String idpCertPem, String expectedIssuer) throws Exception {
        byte[] decoded = Base64.getDecoder().decode(samlResponseBase64.replaceAll("\\s+", ""));
        DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance();
        dbf.setNamespaceAware(true);
        dbf.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        dbf.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        dbf.setFeature("http://xml.org/sax/features/external-general-entities", false);
        dbf.setFeature("http://xml.org/sax/features/external-parameter-entities", false);

        DocumentBuilder builder = dbf.newDocumentBuilder();
        Document doc = builder.parse(new ByteArrayInputStream(decoded));

        // Mark XML ID attributes so DOM XMLDSig references resolve properly
        markIdAttributes(doc.getDocumentElement());

        X509Certificate cert = parsePemCertificate(idpCertPem);

        NodeList sigNodes = doc.getElementsByTagNameNS(XMLSignature.XMLNS, "Signature");
        if (sigNodes.getLength() == 0) {
            throw new SecurityException("Missing SAML XML signature");
        }

        XMLSignatureFactory sigFactory = XMLSignatureFactory.getInstance("DOM");
        boolean anyValid = false;
        for (int i = 0; i < sigNodes.getLength(); i++) {
            DOMValidateContext valContext = new DOMValidateContext(cert.getPublicKey(), sigNodes.item(i));
            valContext.setProperty("org.jcp.xml.dsig.secureValidation", Boolean.TRUE);
            XMLSignature signature = sigFactory.unmarshalXMLSignature(valContext);
            if (signature.validate(valContext)) {
                anyValid = true;
                break;
            }
        }
        if (!anyValid) {
            throw new SecurityException("SAML XML signature validation failed");
        }

        // Validate issuer if configured
        if (expectedIssuer != null && !expectedIssuer.isBlank()) {
            NodeList issuers = doc.getElementsByTagNameNS("urn:oasis:names:tc:SAML:2.0:assertion", "Issuer");
            boolean matchedIssuer = false;
            for (int i = 0; i < issuers.getLength(); i++) {
                String text = issuers.item(i).getTextContent().trim();
                if (expectedIssuer.trim().equals(text)) {
                    matchedIssuer = true;
                    break;
                }
            }
            if (!matchedIssuer) {
                throw new SecurityException("SAML Issuer mismatch");
            }
        }

        // Validate Conditions timestamps (allow 5-minute clock skew)
        NodeList conditions = doc.getElementsByTagNameNS("urn:oasis:names:tc:SAML:2.0:assertion", "Conditions");
        if (conditions.getLength() > 0) {
            Element cond = (Element) conditions.item(0);
            Instant now = Instant.now();
            String notBefore = cond.getAttribute("NotBefore");
            String notOnOrAfter = cond.getAttribute("NotOnOrAfter");
            if (!notBefore.isBlank() && now.plusSeconds(300).isBefore(Instant.parse(notBefore))) {
                throw new SecurityException("SAML assertion not yet valid");
            }
            if (!notOnOrAfter.isBlank() && now.minusSeconds(300).isAfter(Instant.parse(notOnOrAfter))) {
                throw new SecurityException("SAML assertion expired");
            }
        }

        String nameId = "";
        NodeList nameIds = doc.getElementsByTagNameNS("urn:oasis:names:tc:SAML:2.0:assertion", "NameID");
        if (nameIds.getLength() > 0) {
            nameId = nameIds.item(0).getTextContent().trim();
        }

        String email = "";
        String displayName = "";
        NodeList attrs = doc.getElementsByTagNameNS("urn:oasis:names:tc:SAML:2.0:assertion", "Attribute");
        for (int i = 0; i < attrs.getLength(); i++) {
            Element attr = (Element) attrs.item(i);
            String name = attr.getAttribute("Name").toLowerCase();
            NodeList vals = attr.getElementsByTagNameNS("urn:oasis:names:tc:SAML:2.0:assertion", "AttributeValue");
            if (vals.getLength() == 0) continue;
            String val = vals.item(0).getTextContent().trim();
            if ((name.equals("email") || name.equals("mail") || name.endsWith("/emailaddress")) && email.isBlank()) {
                email = val.toLowerCase();
            }
            if ((name.equals("displayname") || name.equals("firstname") || name.endsWith("/name")) && displayName.isBlank()) {
                displayName = val;
            }
        }

        if (email.isBlank() && nameId.contains("@")) {
            email = nameId.toLowerCase();
        }
        if (displayName.isBlank() && email.contains("@")) {
            displayName = email.substring(0, email.indexOf('@'));
        }

        return new SamlProfile(email, displayName, nameId.isBlank() ? email : nameId);
    }

    private static void markIdAttributes(Element el) {
        if (el.hasAttribute("ID")) {
            el.setIdAttribute("ID", true);
        }
        NodeList children = el.getChildNodes();
        for (int i = 0; i < children.getLength(); i++) {
            if (children.item(i) instanceof Element child) {
                markIdAttributes(child);
            }
        }
    }

    private static X509Certificate parsePemCertificate(String pem) throws Exception {
        String clean = pem
                .replace("-----BEGIN CERTIFICATE-----", "")
                .replace("-----END CERTIFICATE-----", "")
                .replaceAll("\\s+", "");
        byte[] der = Base64.getDecoder().decode(clean);
        CertificateFactory cf = CertificateFactory.getInstance("X.509");
        return (X509Certificate) cf.generateCertificate(new ByteArrayInputStream(der));
    }

    private static String escapeXml(String s) {
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&apos;");
    }
}
