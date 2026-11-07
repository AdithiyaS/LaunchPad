package dev.launchpad.readiness;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class ReadinessApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(ReadinessApiApplication.class, args);
    }
}
