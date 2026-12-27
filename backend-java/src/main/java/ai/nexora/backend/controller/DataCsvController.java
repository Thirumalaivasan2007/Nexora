package ai.nexora.backend.controller;

import ai.nexora.backend.domain.DataDatasetEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.DataDatasetRepository;
import ai.nexora.backend.service.AnalyzersService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.GeminiService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/data/csv")
public class DataCsvController {
    private final AuthSessionService sessionService;
    private final DatabaseHealthService healthService;
    private final WorkspaceService workspaceService;
    private final DataDatasetRepository datasetRepo;
    private final AnalyzersService analyzers;
    private final GeminiService geminiService;

    public DataCsvController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            DataDatasetRepository datasetRepo,
            AnalyzersService analyzers,
            GeminiService geminiService) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.datasetRepo = datasetRepo;
        this.analyzers = analyzers;
        this.geminiService = geminiService;
    }

    @GetMapping
    public Map<String, Object> listDatasets(HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        DatabaseHealthService.HealthStatus health = healthService.check();
        if (!health.connected()) {
            return Map.of("persisted", false, "health", health.toMap(), "datasets", List.of());
        }
        WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
        List<DataDatasetEntity> datasets = datasetRepo.findTop20ByWorkspaceIdOrderByCreatedAtDesc(ws.getId());
        return Map.of("persisted", true, "health", health.toMap(), "datasets", datasets);
    }

    @PostMapping
    public Map<String, Object> analyzeCsv(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request, "admin", "developer");
        String name = body.get("name") instanceof String s && !s.isBlank() ? s.trim() : "uploaded-dataset.csv";
        String csvText = body.get("csvText") instanceof String s ? s : "";
        List<String> baseline = toStringList(body.get("baselineHeaders"));

        if (name.length() > 160 || csvText.isBlank() || csvText.length() > 1_000_000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Validation failed");
        }

        AnalyzersService.CsvAnalysisResult analysis = analyzers.analyzeCsvText(csvText, baseline);
        DatabaseHealthService.HealthStatus health = healthService.check();

        if (health.connected()) {
            try {
                WorkspaceEntity ws = workspaceService.getWorkspaceForSession(session, null);
                DataDatasetEntity dataset = new DataDatasetEntity();
                dataset.setWorkspaceId(ws.getId());
                dataset.setName(name);
                dataset.setRowCount(analysis.rowCount());
                dataset.setColumnCount(analysis.columnCount());
                dataset.setColumnsReport(analyzers.toColumnsReportList(analysis.columns()));
                dataset.setDriftAlerts(analysis.driftAlerts());
                dataset = datasetRepo.save(dataset);

                workspaceService.recordAudit(ws.getId(), "Data Intelligence",
                        "Analyzed CSV \"" + name + "\" (" + analysis.rowCount() + " rows, " + analysis.columnCount() + " cols)",
                        session.name(), Map.of("driftAlerts", analysis.driftAlerts().size()));

                return Map.of(
                        "persisted", true,
                        "dataset", dataset,
                        "analysis", analysis,
                        "health", health.toMap()
                );
            } catch (Exception ignored) {}
        }

        return Map.of("persisted", false, "analysis", analysis, "health", health.toMap());
    }

    @PostMapping("/clean")
    public Map<String, Object> cleanAndTransformCsv(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        sessionService.requireSession(request, "admin", "developer");
        String csvText = body.get("csvText") instanceof String s ? s : "";
        if (csvText.isBlank() || csvText.length() > 1_000_000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Provide CSV text under 1MB.");
        }
        String[] rawLines = csvText.replace("\r\n", "\n").split("\n");
        if (rawLines.length == 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Empty CSV.");
        }

        String headerLine = rawLines[0].trim();
        String[] headers = headerLine.split(",");
        Set<String> seenRows = new LinkedHashSet<>();
        List<String> cleanedLines = new ArrayList<>();
        cleanedLines.add(headerLine);
        List<Map<String, String>> jsonRows = new ArrayList<>();

        int removedDuplicates = 0;
        for (int i = 1; i < rawLines.length; i++) {
            String row = rawLines[i].trim();
            if (row.isEmpty()) continue;
            String[] cols = row.split(",", -1);
            StringBuilder normalizedRow = new StringBuilder();
            Map<String, String> rowObj = new LinkedHashMap<>();
            for (int c = 0; c < headers.length; c++) {
                String h = headers[c].trim();
                String v = c < cols.length ? cols[c].trim() : "";
                if ("null".equalsIgnoreCase(v) || "n/a".equalsIgnoreCase(v)) v = "";
                if (c > 0) normalizedRow.append(',');
                normalizedRow.append(v);
                rowObj.put(h.isEmpty() ? "col_" + (c + 1) : h, v);
            }
            String canonical = normalizedRow.toString();
            if (!seenRows.add(canonical)) {
                removedDuplicates++;
            } else {
                cleanedLines.add(canonical);
                if (jsonRows.size() < 100) jsonRows.add(rowObj);
            }
        }

        return Map.of(
                "ok", true,
                "originalRows", Math.max(0, rawLines.length - 1),
                "cleanedRows", cleanedLines.size() - 1,
                "removedDuplicates", removedDuplicates,
                "cleanedCsv", String.join("\n", cleanedLines),
                "jsonPreview", jsonRows
        );
    }

    @PostMapping("/query")
    public Map<String, Object> queryDatasetNaturalLanguage(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        AuthSessionService.ActiveSession session = sessionService.requireSession(request);
        String question = body.get("question") instanceof String s ? s.trim() : "";
        String csvText = body.get("csvText") instanceof String s ? s : "";
        if (question.length() < 3) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Enter a natural language question about your data.");
        }

        List<DataDatasetEntity> datasets = datasetRepo.findTop20ByWorkspaceIdOrderByCreatedAtDesc(session.workspaceId());
        String sample = !csvText.isBlank()
                ? (csvText.length() > 6000 ? csvText.substring(0, 6000) : csvText)
                : (datasets.isEmpty() ? "No CSV data provided yet."
                        : "Latest Dataset: " + datasets.get(0).getName()
                                + " (" + datasets.get(0).getRowCount() + " rows, columns="
                                + datasets.get(0).getColumnsReport() + ")");

        String prompt = """
                You are NEXORA Data Intelligence & Predictive Analytics.
                Answer the user's question and highlight anomalies or predictive trends from this CSV/dataset summary.
                Return valid JSON ONLY:
                {"answer": "clear concise analytical answer", "highlights": ["finding 1", "finding 2"], "prediction": "concise trend outlook"}

                DATASET CONTEXT:
                %s

                QUESTION:
                %s
                """.formatted(sample, question);

        Optional<JsonNode> aiOpt = geminiService.runDomainTask(
                session.workspaceId(), session.email(), "Data Intelligence", "balanced", prompt);
        if (aiOpt.isPresent()) {
            return Map.of("ok", true, "aiPowered", true, "result", aiOpt.get());
        }
        return Map.of("ok", true, "aiPowered", false, "result", Map.of(
                "answer", "Dataset inspected (" + datasets.size() + " saved datasets in workspace).",
                "highlights", List.of("Paste CSV rows above for live Gemini statistical & trend Q&A."),
                "prediction", "Deterministic mode active."
        ));
    }

    private static List<String> toStringList(Object o) {
        if (!(o instanceof List<?> list)) return List.of();
        List<String> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof String s) out.add(s);
        }
        return out;
    }
}
