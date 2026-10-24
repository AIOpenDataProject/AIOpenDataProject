import { useEffect, useState } from 'react';

// 창 크기. 폭으로 넓은 화면/스마트폰 배치를 고르고, 높이로 바텀시트 높이를 정한다.
export default function useWindowSize() {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    const onResize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
}
