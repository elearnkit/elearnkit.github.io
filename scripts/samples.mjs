// Original, miniature packages for inspecting metadata. Course code never runs.
const page = '<!doctype html><title>eLearnKit sample</title><p>Sample lesson</p>';

function scorm(legacy) {
  const type = legacy ? 'scormtype' : 'scormType';
  const ns = legacy ? 'adlcp_rootv1p2' : 'adlcp_v1p3';
  return {
    'imsmanifest.xml': `<manifest identifier="field-notes" version="1.0" xmlns:adlcp="http://www.adlnet.org/xsd/${ns}">
      <metadata>
        <schema>ADL SCORM</schema><schemaversion>${legacy ? '1.2' : '2004 4th Edition'}</schemaversion>
      </metadata>
      <organizations default="main">
        <organization identifier="main">
          <title>Field notes in botany</title>
          <item identifier="chapter">
            <title>Leaf identification</title>
            <item identifier="intro" identifierref="lesson"><title>Recognize leaf shapes</title></item>
            <item identifier="quiz" identifierref="test">
              <title>Test your knowledge</title>
              ${legacy
                ? '<adlcp:masteryscore>80</adlcp:masteryscore>'
                : '<adlcp:completionThreshold completedByMeasure="true" minProgressMeasure="0.8"/>'}
            </item>
          </item>
        </organization>
      </organizations>
      <resources>
        <resource identifier="lesson" type="webcontent" adlcp:${type}="sco" href="lesson.html"/>
        <resource identifier="test" type="webcontent" adlcp:${type}="sco" href="quiz.html"/>
      </resources>
    </manifest>`,
    'lesson.html': page,
    'quiz.html': page,
  };
}

export const samples = {
  SCORM_12: scorm(true),
  SCORM_2004: scorm(false),
  AICC: {
    'stars.crs': '[Course]\nCourse_Title=Mapping the night sky\nCourse_ID=stars\nVersion=1.2',
    'stars.au': 'System_ID,File_Name\nAU2,practice.html\nAU1,chart.html',
    'stars.des': 'System_ID,Description\nAU1,Read a star chart.\nAU2,Find a constellation.',
    'stars.cst': 'Block,Member,Prerequisites\nROOT,AU1,\nROOT,AU2,AU1',
    'chart.html': page,
    'practice.html': page,
  },
  CMI5: {
    'cmi5.xml': `<courseStructure xmlns="https://w3id.org/xapi/profiles/cmi5/v1/CourseStructure.xsd">
      <course id="https://example.org/maps">
        <title><langstring lang="en">Reading contour maps</langstring></title>
        <description><langstring lang="en">Estimate the elevation of a trail.</langstring></description>
      </course>
      <au id="https://example.org/maps/trails" moveOn="Passed" masteryScore="0.8">
        <title><langstring lang="en">Trail maps</langstring></title><url>trail.html</url>
      </au>
    </courseStructure>`,
    'trail.html': page,
  },
  XAPI: {
    'tincan.xml': `<tincan xmlns="http://projecttincan.com/tincan.xsd"><activities>
      <activity id="https://example.org/clouds" type="http://adlnet.gov/expapi/activities/course">
        <name lang="en">A guide to clouds</name><name lang="fr">Guide des nuages</name>
        <description lang="en">Recognize cloud formations.</description>
        <launch lang="en">clouds.html</launch>
      </activity>
    </activities></tincan>`,
    'clouds.html': page,
  },
};
