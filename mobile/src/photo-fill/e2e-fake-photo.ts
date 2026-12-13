/**
 * 앱 Maestro 번들에서만 쓰는 가짜 사진 (mobile/scripts/maestro.sh의 photo 변형이 EXPO_PUBLIC_E2E_FAKE_PHOTO=1을 넣는다).
 * 지금 시뮬레이터 앱에는 사진 네이티브 모듈이 없어(1월 빌드부터, stack-v2 F.15.5) 칸이 숨는다. 칸·액션 시트·읽는 중·결과·실패를
 * 캡처하려고 네이티브 대신 이것을 쓴다. 운영·시뮬레이터 EAS 빌드에는 값이 없어 쓰이지 않는다 (EXPO_PUBLIC_E2E_UNLOCK_KEY와 같은 방식).
 * - 사진 찍기: 시뮬레이터처럼 카메라 없음 (design-v3 60.8)
 * - 사진에서 고르기: 16 px JPEG 한 장 (서버의 파일 서명 검사를 지난다. E2E 서버의 가짜 AI는 사진을 보지 않고 대본 답을 준다)
 */
import type { PhotoSource, TakenPhoto } from "./take-photo";

export const E2E_FAKE_PHOTO = process.env.EXPO_PUBLIC_E2E_FAKE_PHOTO === "1";

const TINY_JPEG =
  "/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAAEKADAAQAAAABAAAAEAAAAAD/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9sAQwAEBAQEBAQGBAQGCQYGBgkMCQkJCQwPDAwMDAwPEg8PDw8PDxISEhISEhISFRUVFRUVGRkZGRkcHBwcHBwcHBwc/9sAQwEEBQUHBwcMBwcMHRQQFB0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0d/90ABAAB/9oADAMBAAIRAxEAPwDmPBnhi38UaoLa/wBSttKsosNNPcSoh2ntGrEbmP5DqfQ2fHfhbTPC2pQ2+jarDq9pNGWE8UkbYYMcqVRjjC7evUk4q58OPGGl+EdWkfXNMi1Kwuwqyh40d49pOHTeCO5yuRnjnij4j+MNL8XatG+h6ZFpthaBliCRojybiMu+wAdhhcnHPPNfs/NifrtrP2dvK3+d7nh2h7PzP//Z";

export async function takeFakePhoto(source: PhotoSource): Promise<TakenPhoto> {
  return source === "camera"
    ? { kind: "no_camera" }
    : { kind: "photo", base64: TINY_JPEG };
}
