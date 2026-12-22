# AGENTS.md: Java & Spring Zero-Breakage CVE Remediation Guardrails

These rules extend the root `AGENTS.md` for Maven (`pom.xml`) and Gradle (`build.gradle` / `build.gradle.kts`) repositories, including Spring Boot, Spring Framework, Jackson, Apache Tomcat, Netty, and Log4j2 services.

## Red lines

1. **Never guess a fixed artifact version.** Use only versions verified in the current session from Trivy, OSV-Scanner, Grype, OSV.dev, GHSA, NVD, or an Apache/Spring advisory. If unverified, write `FIXED VERSION UNVERIFIED: DO NOT UPGRADE` and stop.
2. **Never cross a major framework or servlet boundary without human sign-off.** Do not upgrade Spring Boot `2.x -> 3.x`, Spring Framework `5.x -> 6.x`, Apache Tomcat `9.x -> 10.x/11.x`, or `javax.* -> jakarta.*` to resolve a CVE.
3. **Never run blind upgrade plugins.** Do not run `mvn versions:use-latest-releases`, `mvn versions:use-latest-versions`, or blanket Gradle `resolutionStrategy.force` across unrelated coordinates.
4. **Never split version-aligned BOM families.** Keep multi-module families at one exact version via their BOM: `log4j-bom` (`log4j-api`, `log4j-core`, `log4j-slf4j-impl`), `jackson-bom` (`jackson-core`, `jackson-databind`, `jackson-annotations`), `spring-framework-bom`, and embedded Tomcat artifacts.
5. **Never disable TLS or checksum verification** (`-Dmaven.wagon.http.ssl.insecure=true`, `allowInsecureProtocol = true`, or custom trust-all `X509TrustManager`). Behind a corporate CA, import the root CA into the JDK truststore (`cacerts`) or pass `-Djavax.net.ssl.trustStore`.

## Safe override & pinning patterns

### Maven (`pom.xml`)

Prefer Spring Boot's managed version property when inheriting from `spring-boot-starter-parent`:

```xml
<properties>
  <tomcat.version>10.1.35</tomcat.version>
  <spring-framework.version>6.1.13</spring-framework.version>
  <log4j2.version>2.24.3</log4j2.version>
</properties>
```

For multi-module repos or transitive dependencies without a Spring Boot parent property, import the upstream BOM or pin the exact coordinate in `<dependencyManagement>`:

```xml
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>com.fasterxml.jackson</groupId>
      <artifactId>jackson-bom</artifactId>
      <version>2.18.2</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
```

### Gradle (`build.gradle` / `build.gradle.kts`)

Use `platform(...)` or scoped `constraints` with a same-major upper bound instead of forcing arbitrary versions:

```groovy
dependencies {
    implementation platform('org.apache.logging.log4j:log4j-bom:2.24.3')
    constraints {
        implementation('org.apache.tomcat.embed:tomcat-embed-core') {
            version { strictly '[10.1.35, 10.2)' }
            because 'Patch CVE-2025-24813 within Tomcat 10.1.x'
        }
    }
}
```

## Breaking-change & compatibility checks

- **Spring Boot & JDK baseline**: Confirm `<java.version>` / `sourceCompatibility` before bumping any Spring or Jetty/Tomcat minor. Spring Framework `6.x` and Spring Boot `3.x` require JDK 17+.
- **Jackson**: Always align `jackson-databind`, `jackson-core`, `jackson-annotations`, and `jackson-datatype-*` through `jackson-bom` to prevent `NoSuchMethodError` at runtime.
- **Log4j2**: Verify whether `log4j-core` is actually on the runtime classpath. Default Spring Boot apps using Logback + `log4j-to-slf4j` do not bundle `log4j-core`.
- **Tomcat**: Match the active major line (`9.0.x` for Spring Boot 2 / `javax.servlet`, `10.1.x` for Spring Boot 3 / `jakarta.servlet`, `11.0.x` for Jakarta EE 11). Also check `DefaultServlet` `readonly` and session store configuration for reachability.
- **Shaded / uber JARs**: Check `maven-shade-plugin` or ShadowJar outputs—updating `<dependencyManagement>` does not patch a class relocated inside a third-party shaded artifact.

## Reachability & verification commands

```bash
# Confirm resolved transitive coordinate in Maven
mvn dependency:tree -Dincludes=org.apache.tomcat.embed:tomcat-embed-core

# Confirm resolved coordinate and why it was selected in Gradle
./gradlew dependencyInsight --dependency tomcat-embed-core --configuration runtimeClasspath

# Verify packaged fat JAR contains no stale vulnerable version
jar tf target/*.jar | grep -E "log4j-core|tomcat-embed-core|spring-webmvc"

# Run compile + test suite
mvn test
./gradlew test
```

## Before reporting a fix as done

- Re-run `mvn dependency:tree` (or `./gradlew dependencyInsight`) and paste the resolved version.
- Re-run the vulnerability scanner (OSV-Scanner or Trivy) against the updated `pom.xml` / lockfile / JAR and confirm the CVE is cleared.
- Run `mvn test` or `./gradlew test` and report real pass/fail output.
- Include a one-line rollback command (`git checkout -- pom.xml` or `git checkout -- build.gradle gradle.lockfile`).
