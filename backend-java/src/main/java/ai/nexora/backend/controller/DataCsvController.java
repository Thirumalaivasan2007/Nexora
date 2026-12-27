package ai.nexora.backend.controller;

import ai.nexora.backend.domain.DataDatasetEntity;
import ai.nexora.backend.domain.WorkspaceEntity;
import ai.nexora.backend.repository.DataDatasetRepository;
import ai.nexora.backend.service.AnalyzersService;
import ai.nexora.backend.service.AuthSessionService;
import ai.nexora.backend.service.DatabaseHealthService;
import ai.nexora.backend.service.WorkspaceService;
import ai.nexora.backend.web.GlobalExceptionHandler.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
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

    public DataCsvController(
            AuthSessionService sessionService,
            DatabaseHealthService healthService,
            WorkspaceService workspaceService,
            DataDatasetRepository datasetRepo,
            AnalyzersService analyzers) {
        this.sessionService = sessionService;
        this.healthService = healthService;
        this.workspaceService = workspaceService;
        this.datasetRepo = datasetRepo;
        this.analyzers = analyzers;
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

    private static List<String> toStringList(Object o) {
        if (!(o instanceof List<?> list)) return List.of();
        List<String> out = new ArrayList<>();
        for (Object item : list) {
            if (item instanceof String s) out.add(s);
        }
        return out;
    }
}
