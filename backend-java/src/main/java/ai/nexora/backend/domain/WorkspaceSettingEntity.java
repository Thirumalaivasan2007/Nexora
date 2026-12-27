package ai.nexora.backend.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "workspace_settings")
public class WorkspaceSettingEntity {
    @Id
    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Column(name = "monthly_token_limit", nullable = false)
    private int monthlyTokenLimit = 2_000_000;

    @Column(name = "retention_days", nullable = false)
    private int retentionDays = 90;

    @Column(name = "pii_redaction_enabled", nullable = false)
    private boolean piiRedactionEnabled = true;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public UUID getWorkspaceId() { return workspaceId; }
    public void setWorkspaceId(UUID workspaceId) { this.workspaceId = workspaceId; }
    public int getMonthlyTokenLimit() { return monthlyTokenLimit; }
    public void setMonthlyTokenLimit(int monthlyTokenLimit) { this.monthlyTokenLimit = monthlyTokenLimit; }
    public int getRetentionDays() { return retentionDays; }
    public void setRetentionDays(int retentionDays) { this.retentionDays = retentionDays; }
    public boolean isPiiRedactionEnabled() { return piiRedactionEnabled; }
    public void setPiiRedactionEnabled(boolean piiRedactionEnabled) { this.piiRedactionEnabled = piiRedactionEnabled; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
