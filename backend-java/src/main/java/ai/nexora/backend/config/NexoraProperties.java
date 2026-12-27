package ai.nexora.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "nexora")
public class NexoraProperties {
    private String appUrl = "http://localhost:3000";
    private String workspaceRoot = "..";
    private String authSecret = "";
    private String supabaseUrl = "";
    private String supabaseKey = "";
    private boolean dbConfigured = false;
    private String dbProvider = "unconfigured";
    private boolean aiConfigured = false;
    private String geminiApiKey = "";
    private String geminiModel = "gemini-3.5-flash-lite";

    public String getAppUrl() {
        return appUrl == null ? "http://localhost:3000" : appUrl.trim().replaceAll("/+$", "");
    }

    public void setAppUrl(String appUrl) {
        this.appUrl = appUrl;
    }

    public String getWorkspaceRoot() {
        return workspaceRoot;
    }

    public void setWorkspaceRoot(String workspaceRoot) {
        this.workspaceRoot = workspaceRoot;
    }

    public String getAuthSecret() {
        return authSecret;
    }

    public void setAuthSecret(String authSecret) {
        this.authSecret = authSecret;
    }

    public String getSupabaseUrl() {
        return supabaseUrl;
    }

    public void setSupabaseUrl(String supabaseUrl) {
        this.supabaseUrl = supabaseUrl;
    }

    public String getSupabaseKey() {
        return supabaseKey;
    }

    public void setSupabaseKey(String supabaseKey) {
        this.supabaseKey = supabaseKey;
    }

    public boolean isDbConfigured() {
        return dbConfigured;
    }

    public void setDbConfigured(boolean dbConfigured) {
        this.dbConfigured = dbConfigured;
    }

    public String getDbProvider() {
        return dbProvider;
    }

    public void setDbProvider(String dbProvider) {
        this.dbProvider = dbProvider;
    }

    public boolean isAiConfigured() {
        return aiConfigured;
    }

    public void setAiConfigured(boolean aiConfigured) {
        this.aiConfigured = aiConfigured;
    }

    public String getGeminiApiKey() {
        return geminiApiKey;
    }

    public void setGeminiApiKey(String geminiApiKey) {
        this.geminiApiKey = geminiApiKey;
    }

    public String getGeminiModel() {
        return (geminiModel == null || geminiModel.isBlank()) ? "gemini-3.5-flash-lite" : geminiModel.trim();
    }

    public void setGeminiModel(String geminiModel) {
        this.geminiModel = geminiModel;
    }
}
