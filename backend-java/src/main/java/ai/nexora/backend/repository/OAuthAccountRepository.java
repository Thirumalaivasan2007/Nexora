package ai.nexora.backend.repository;

import ai.nexora.backend.domain.OAuthAccountEntity;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OAuthAccountRepository extends JpaRepository<OAuthAccountEntity, UUID> {
    boolean existsByProviderAndProviderAccountId(String provider, String providerAccountId);
}
