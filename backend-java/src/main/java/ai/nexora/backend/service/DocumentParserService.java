package ai.nexora.backend.service;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import javax.xml.parsers.DocumentBuilderFactory;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Service;
import org.w3c.dom.Document;
import org.w3c.dom.NodeList;

/**
 * Extracts clean plain text from PDF, DOCX, CSV, JSON, Markdown, and source code files.
 */
@Service
public class DocumentParserService {
    private static final int MAX_TEXT_CHARS = 180_000;

    public String extractText(String filename, byte[] bytes) {
        if (bytes == null || bytes.length == 0) return "";
        String lower = filename != null ? filename.toLowerCase(Locale.ROOT) : "";

        if (lower.endsWith(".pdf")) {
            return clamp(extractPdf(bytes));
        }
        if (lower.endsWith(".docx")) {
            return clamp(extractDocx(bytes));
        }
        return clamp(new String(bytes, StandardCharsets.UTF_8));
    }

    private String extractPdf(byte[] bytes) {
        try (PDDocument doc = PDDocument.load(bytes)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            String text = stripper.getText(doc);
            return text != null ? text.trim() : "";
        } catch (Exception e) {
            throw new IllegalArgumentException("Could not parse PDF content: " + e.getMessage());
        }
    }

    private String extractDocx(byte[] bytes) {
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                if ("word/document.xml".equals(entry.getName())) {
                    DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
                    factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
                    factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
                    factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
                    factory.setExpandEntityReferences(false);
                    Document doc = factory.newDocumentBuilder().parse(nonClosing(zis));
                    NodeList nodes = doc.getElementsByTagName("w:t");
                    StringBuilder sb = new StringBuilder();
                    for (int i = 0; i < nodes.getLength(); i++) {
                        sb.append(nodes.item(i).getTextContent());
                        if (i + 1 < nodes.getLength()) sb.append(' ');
                    }
                    return sb.toString().trim();
                }
            }
            return "";
        } catch (Exception e) {
            throw new IllegalArgumentException("Could not parse DOCX document: " + e.getMessage());
        }
    }

    private static InputStream nonClosing(ZipInputStream zis) {
        return new InputStream() {
            @Override
            public int read() throws java.io.IOException { return zis.read(); }
            @Override
            public int read(byte[] b, int off, int len) throws java.io.IOException { return zis.read(b, off, len); }
            @Override
            public void close() {}
        };
    }

    private static String clamp(String text) {
        if (text == null) return "";
        return text.length() > MAX_TEXT_CHARS ? text.substring(0, MAX_TEXT_CHARS) : text;
    }
}
