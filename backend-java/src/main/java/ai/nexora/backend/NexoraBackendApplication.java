package ai.nexora.backend;

import ai.nexora.backend.config.EnvBootstrap;
import ai.nexora.backend.config.NexoraProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableConfigurationProperties(NexoraProperties.class)
public class NexoraBackendApplication {
    public static void main(String[] args) {
        EnvBootstrap.loadAndConfigure();
        SpringApplication.run(NexoraBackendApplication.class, args);
    }
}
