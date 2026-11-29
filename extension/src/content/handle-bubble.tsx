type Props = { text: string };

/** 손잡이 왼쪽의 말풍선 (design-v2 20.2 좁은 창, 20.7 접힌 채 결과). 손잡이를 가리키는 꼬리가 있다. */
export function HandleBubble({ text }: Props) {
  return (
    <p className="bubble" role="status">
      {text}
    </p>
  );
}
