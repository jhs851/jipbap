/**
 * 오류 글에서 접속 값(호스트·역할 이름·비밀번호·프로젝트 ref)을 가린다 (순수, api-v3 19.12).
 * 에이전트가 이 명령을 돌리면 화면 글이 대화 기록에 남으므로, 접속 오류가 주소를 담아도 가려서 찍는다.
 */
export function redactConnection(message: string, url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "접속 값 파일의 주소 모양이 다릅니다.";
  }
  const secrets = [
    decodeURIComponent(parsed.password),
    decodeURIComponent(parsed.username),
    parsed.hostname,
    // 역할 이름 뒤의 프로젝트 ref (assistant_log_reader.<ref>)
    decodeURIComponent(parsed.username).split(".").slice(1).join("."),
  ]
    .filter((value) => value.length >= 4)
    .sort((a, b) => b.length - a.length);
  let out = message;
  for (const secret of secrets) {
    out = out.replaceAll(secret, "[가림]");
  }
  return out;
}
