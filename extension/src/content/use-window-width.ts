/** 브라우저 창 안쪽 폭. 창 크기를 바꾸면 바로 다시 그린다 (design-v2 20.2 "창 폭이 바뀌면 바로 다시 판단"). */
import { useEffect, useState } from "react";

export function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return width;
}
