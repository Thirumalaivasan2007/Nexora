package ai.nexora.backend;

import ai.nexora.backend.config.EnvBootstrap;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import ai.nexora.backend.config.NexoraProperties;

@SpringBootApplication
@EnableConfigurationProperties(NexoraProperties.class)
public class NexoraBackendApplication {
    public static void main(String[] args) {
        EnvBootstrap.loadAndConfigure();
        SpringApplication.run(NexoraBackendApplication.class, args);
    }
}
