/**
 * 사진 찍기·고르기 → 서버에 보낼 JPEG (docs/stack-v2.md F.15.2, design-v3 60.2·60.8).
 * - 찍기: 카메라 권한을 묻고(처음이면 iOS 권한 창) 시스템 카메라. 거부면 camera_denied, 시뮬레이터(카메라 없음)면 no_camera
 * - 고르기: 시스템 사진 고르기(PHPicker, 한 장, 권한 창 없음)
 * - 고른 사진(HEIC일 수 있고 위치·회전 정보가 들어 있음)을 긴 변 1568 px 안으로 줄이며 회전을 그림에 굽고, JPEG로 새로 만든다.
 *   새로 만든 JPEG에는 원본의 사진 정보(EXIF·GPS)가 따라가지 않는다 (F.15.2 3번)
 * - 두 모듈이 앱 캐시에 남긴 사본은 base64를 읽은 뒤 바로 지운다 (60.8 "집밥에 저장하지 않습니다"를 기기 안에서도)
 *
 * 네이티브 모듈은 부를 때 불러온다: 없는 빌드(빌드 8, 지금 시뮬레이터 앱)에서 불러오기만 해도 멈추므로
 * nativeAvailability.photoFill이 참일 때만 이 파일의 함수를 부른다 (F.15.5).
 */

import {
  ApplicationReleaseType,
  getIosApplicationReleaseTypeAsync,
} from "expo-application";
import { File } from "expo-file-system";
import type * as ImageManipulatorModule from "expo-image-manipulator";
import type * as ImagePickerModule from "expo-image-picker";

export type PhotoSource = "camera" | "library";

export type TakenPhoto =
  | { kind: "photo"; base64: string }
  /** 카메라나 사진 고르기에서 취소 (60.2: 아무 일 없음) */
  | { kind: "cancelled" }
  /** 카메라 권한 거부 (60.8) */
  | { kind: "camera_denied" }
  /** 기기에 카메라가 없음 — 시뮬레이터 (60.8, 개발 확인용) */
  | { kind: "no_camera" }
  /** 사진을 읽거나 줄이지 못함 → 60.5 "이 사진은 보낼 수 없습니다" */
  | { kind: "unusable" };

/** 긴 변 (px)과 JPEG 품질: be가 실제 AI 확인에 쓴 사진과 같게 (api-v3 15.7) */
const LONG_SIDE = 1568;
const JPEG_QUALITY = 0.85;

function imagePicker(): typeof ImagePickerModule {
  return require("expo-image-picker") as typeof ImagePickerModule;
}

function imageManipulator(): typeof ImageManipulatorModule {
  return require("expo-image-manipulator") as typeof ImageManipulatorModule;
}

/** 카메라 권한이 지금 허용인가 (설정에서 켜고 돌아왔을 때 다시 읽는다, 60.8) */
export async function cameraGranted(): Promise<boolean> {
  try {
    return (await imagePicker().getCameraPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** 시뮬레이터면 카메라가 없다. 이미 든 expo-application으로 안다 (새 모듈 없이, F.15.3) */
async function hasCamera(): Promise<boolean> {
  try {
    return (
      (await getIosApplicationReleaseTypeAsync()) !==
      ApplicationReleaseType.SIMULATOR
    );
  } catch {
    return true;
  }
}

function deleteQuietly(uri: string | undefined) {
  if (uri === undefined) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // 지우지 못해도 앱 캐시라 iOS가 언젠가 비운다. 사진 보내기는 막지 않는다
  }
}

async function pick(source: PhotoSource): Promise<TakenPhoto | string> {
  const picker = imagePicker();
  const options: ImagePickerModule.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 1,
    exif: false,
    base64: false,
  };
  if (source === "camera") {
    if (!(await hasCamera())) return { kind: "no_camera" };
    const permission = await picker.requestCameraPermissionsAsync();
    if (!permission.granted) return { kind: "camera_denied" };
  }
  const result =
    source === "camera"
      ? await picker.launchCameraAsync(options)
      : await picker.launchImageLibraryAsync(options);
  if (result.canceled) return { kind: "cancelled" };
  const asset = result.assets[0];
  return asset === undefined ? { kind: "cancelled" } : asset.uri;
}

/** 찍거나 골라 보낼 JPEG(base64)를 만든다. 사본은 이 함수 안에서 모두 지운다 */
export async function takePhoto(source: PhotoSource): Promise<TakenPhoto> {
  let picked: TakenPhoto | string;
  try {
    picked = await pick(source);
  } catch {
    // 카메라를 열지 못함(권한 예외 등)은 권한 거부와 같이 안내한다. 고르기 실패는 보낼 수 없는 사진
    return source === "camera"
      ? { kind: "camera_denied" }
      : { kind: "unusable" };
  }
  if (typeof picked !== "string") return picked;

  let savedUri: string | undefined;
  try {
    const manipulator = imageManipulator();
    const image = await manipulator.ImageManipulator.manipulate(picked, {
      maxWidth: LONG_SIDE,
      maxHeight: LONG_SIDE,
    }).renderAsync();
    const saved = await image.saveAsync({
      format: manipulator.SaveFormat.JPEG,
      compress: JPEG_QUALITY,
      base64: true,
    });
    savedUri = saved.uri;
    return saved.base64 === undefined || saved.base64 === ""
      ? { kind: "unusable" }
      : { kind: "photo", base64: saved.base64 };
  } catch {
    return { kind: "unusable" };
  } finally {
    deleteQuietly(picked);
    deleteQuietly(savedUri);
  }
}
