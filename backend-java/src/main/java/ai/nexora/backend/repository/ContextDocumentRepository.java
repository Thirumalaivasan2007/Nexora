package ai.nexora.backend.repository;

import ai.nexora.backend.domain.ContextDocumentEntity;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ContextDocumentRepository extends JpaRepository<ContextDocumentEntity, UUID> {
    List<ContextDocumentEntity> findTop50ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    List<ContextDocumentEntity> findTop30ByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    boolean existsByWorkspaceIdAndTitle(UUID workspaceId, String title);

    @Query("""
            SELECT d FROM ContextDocumentEntity d
            WHERE d.workspaceId = :workspaceId
              AND (LOWER(d.title) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(d.content) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(d.summary) LIKE LOWER(CONCAT('%', :q, '%')))
            ORDER BY d.createdAt DESC
            """)
    List<ContextDocumentEntity> searchDocuments(@Param("workspaceId") UUID workspaceId, @Param("q") String q);
}
