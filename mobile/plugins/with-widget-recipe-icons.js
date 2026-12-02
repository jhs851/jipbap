/**
 * 위젯 확장(ExpoWidgetsTarget)에 레시피 그림 에셋 카탈로그를 넣는 설정 플러그인 (design-v3 39.5, F3-19).
 *
 * 위젯은 앱과 다른 번들에서 돌아 앱의 그림(assets/recipe-icons)을 읽지 못한다. SwiftUI `Image("recipe-pork")`는
 * 위젯 확장 번들의 에셋 카탈로그에서 찾으므로, 그림 원본(docs/icon/recipe/*.svg를 옮긴 assets/widget-recipe-icons)을
 * 벡터 보존·템플릿 이미지 세트로 만들어 그 대상의 Resources에 넣는다. expo-widgets 플러그인은 Localizable.strings 말고는
 * 리소스를 넣지 않는다 (expo-widgets 58.0.30 plugin/build/ios/xcode/addBuildPhases.js).
 *
 * 순서: app.json에서 expo-widgets **앞**에 둔다. 같은 mod는 나중에 더한 것이 먼저 돌므로(config-plugins withMod),
 * 앞에 두어야 expo-widgets가 위젯 대상을 만든 뒤 이 플러그인이 돈다.
 */
const fs = require("node:fs");
const path = require("node:path");
const { withXcodeProject } = require("expo/config-plugins");

const TARGET_NAME = "ExpoWidgetsTarget";
const CATALOG = "RecipeIcons.xcassets";
const SOURCE_DIR = path.join(__dirname, "..", "assets", "widget-recipe-icons");

function writeCatalog(targetDir) {
  const catalogDir = path.join(targetDir, CATALOG);
  fs.rmSync(catalogDir, { recursive: true, force: true });
  fs.mkdirSync(catalogDir, { recursive: true });
  fs.writeFileSync(
    path.join(catalogDir, "Contents.json"),
    `${JSON.stringify({ info: { author: "xcode", version: 1 } }, null, 2)}\n`,
  );
  for (const file of fs.readdirSync(SOURCE_DIR)) {
    if (!file.endsWith(".svg")) continue;
    const name = `recipe-${path.basename(file, ".svg")}`;
    const setDir = path.join(catalogDir, `${name}.imageset`);
    fs.mkdirSync(setDir, { recursive: true });
    fs.copyFileSync(path.join(SOURCE_DIR, file), path.join(setDir, file));
    fs.writeFileSync(
      path.join(setDir, "Contents.json"),
      `${JSON.stringify(
        {
          images: [{ filename: file, idiom: "universal" }],
          info: { author: "xcode", version: 1 },
          properties: {
            "preserves-vector-representation": true,
            "template-rendering-intent": "template",
          },
        },
        null,
        2,
      )}\n`,
    );
  }
}

function findTargetUuid(project) {
  const targets = project.pbxNativeTargetSection();
  return Object.keys(targets).find((key) => {
    const target = targets[key];
    return (
      typeof target === "object" &&
      String(target.name).replaceAll('"', "") === TARGET_NAME
    );
  });
}

function withWidgetRecipeIcons(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const targetUuid = findTargetUuid(project);
    if (targetUuid === undefined) {
      throw new Error(
        `${TARGET_NAME} 대상이 없다. app.json에서 이 플러그인을 expo-widgets 앞에 두었는지 확인한다.`,
      );
    }
    writeCatalog(path.join(config.modRequest.platformProjectRoot, TARGET_NAME));

    const objects = project.hash.project.objects;
    const already = Object.values(objects.PBXFileReference ?? {}).some(
      (ref) =>
        typeof ref === "object" &&
        String(ref.path).replaceAll('"', "") === CATALOG,
    );
    if (already) return config;

    // 위젯 대상의 Resources 단계. xcode 라이브러리의 pbxResourcesBuildPhaseObj·addResourceFile은 대상에 없으면
    // 앱 대상의 것을 돌려줘 그림이 앱 번들로 들어갔다 (prebuild로 확인). 그래서 대상의 buildPhases에서 직접 찾고 없으면 만든다.
    const target = project.pbxNativeTargetSection()[targetUuid];
    const phases = objects.PBXResourcesBuildPhase ?? {};
    objects.PBXResourcesBuildPhase = phases;
    let phaseUuid = target.buildPhases
      .map((phase) => phase.value)
      .find((uuid) => typeof phases[uuid] === "object");
    if (phaseUuid === undefined) {
      phaseUuid = project.generateUuid();
      phases[phaseUuid] = {
        isa: "PBXResourcesBuildPhase",
        buildActionMask: 2147483647,
        files: [],
        runOnlyForDeploymentPostprocessing: 0,
      };
      phases[`${phaseUuid}_comment`] = "Resources";
      target.buildPhases.push({ value: phaseUuid, comment: "Resources" });
    }

    const fileRefUuid = project.generateUuid();
    objects.PBXFileReference[fileRefUuid] = {
      isa: "PBXFileReference",
      lastKnownFileType: "folder.assetcatalog",
      path: CATALOG,
      sourceTree: '"<group>"',
    };
    objects.PBXFileReference[`${fileRefUuid}_comment`] = CATALOG;

    const buildFileUuid = project.generateUuid();
    objects.PBXBuildFile[buildFileUuid] = {
      isa: "PBXBuildFile",
      fileRef: fileRefUuid,
      fileRef_comment: CATALOG,
    };
    objects.PBXBuildFile[`${buildFileUuid}_comment`] =
      `${CATALOG} in Resources`;
    phases[phaseUuid].files.push({
      value: buildFileUuid,
      comment: `${CATALOG} in Resources`,
    });

    const groupKey = project.findPBXGroupKey({ name: TARGET_NAME });
    objects.PBXGroup[groupKey].children.push({
      value: fileRefUuid,
      comment: CATALOG,
    });
    return config;
  });
}

module.exports = withWidgetRecipeIcons;
