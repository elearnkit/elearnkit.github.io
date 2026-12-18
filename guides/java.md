## Install with Maven

Use Java 17 or later. Add this dependency inside `<dependencies>` in your Maven project's
`pom.xml`. [Version 1.2.4 on Maven Central](https://central.sonatype.com/artifact/dev.jcputney/elearning-module-parser/1.2.4)
uses the original group and artifact IDs.

```xml
<dependency>
  <groupId>dev.jcputney</groupId>
  <artifactId>elearning-module-parser</artifactId>
  <version>1.2.4</version>
</dependency>
```

For Gradle with the Kotlin DSL, use the same coordinates in `dependencies`.

```kotlin
implementation("dev.jcputney:elearning-module-parser:1.2.4")
```

## Inspect a ZIP or folder

Save the class below as `src/main/java/InspectCourse.java`. Pass a course ZIP or
an extracted directory with the manifest at its root. The factory detects the
format. The try-with-resources block closes the ZIP even if parsing fails.

```java
import dev.jcputney.elearning.parser.api.FileAccess;
import dev.jcputney.elearning.parser.exception.ModuleException;
import dev.jcputney.elearning.parser.impl.access.LocalFileAccess;
import dev.jcputney.elearning.parser.impl.access.ZipFileAccess;
import dev.jcputney.elearning.parser.impl.factory.DefaultModuleParserFactory;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

public class InspectCourse {
  static void inspect(FileAccess files) throws ModuleException {
    var course = new DefaultModuleParserFactory(files).parseModule();
    System.out.println(course.getModuleType());
    System.out.println(course.getTitle());
    System.out.println(course.getLaunchUrl());
  }

  public static void main(String[] args) throws IOException, ModuleException {
    if (Files.isDirectory(Path.of(args[0]))) {
      inspect(new LocalFileAccess(args[0]));
    } else {
      try (var zip = new ZipFileAccess(args[0])) {
        inspect(zip);
      }
    }
  }
}
```

[Download the sample ZIP](../reading-maps.zip), save it as `course.zip` at your
project root and run this command with your Maven wrapper.

```sh
./mvnw -q compile org.codehaus.mojo:exec-maven-plugin:3.5.0:java \
  -Dexec.mainClass=InspectCourse -Dexec.args=course.zip
```

Look for **Reading maps** and `units/map.html?view=grid&page=1` in the output.
The sample contains just the manifest. Its launch URL illustrates how query
parameters survive parsing.

## Read metadata

The factory returns `ModuleMetadata<?>`. Use the common getters before you
branch on the format.

| Method | Use |
| --- | --- |
| `getModuleType()` | Identify SCORM 1.2, SCORM 2004, AICC, cmi5 or Tin Can. |
| `getModuleEditionType()` | Read the detected edition independently of the package version. |
| `getTitle()`, `getIdentifier()` | Display a course name and the author's identifier. |
| `getManifestFile()`, `getLaunchUrl()` | Locate the selected manifest and the proposed launch target. |
| `getManifest()` | Access format-specific data in the underlying manifest. |
| `hasMultipleLaunchableUnits()` | Decide whether to offer a choice of units. |

## Handle failures

Opening the ZIP can raise `IOException`. Catch `ModuleException` at the
import boundary for detection and parsing failures. Keep the original exception
when logging failures so you can distinguish an unsupported package from an
unreadable manifest. A parsed launch path still needs checking against the
content you actually import.

## Source and version

[Java API reference](https://javadoc.io/doc/dev.jcputney/elearning-module-parser/1.2.4/)
and [library repository](https://github.com/elearnkit/elearning-parser-java).
The [conformance report](../../conformance/) identifies the source commit used
for each run. Those results may include changes made after the Maven release.
