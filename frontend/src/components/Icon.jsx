// 선 아이콘 (viewBox 24x24). path 는 SVG 안쪽 문자열.
export const ICON = {
  save: '<path d="M7 4h10a1 1 0 011 1v15l-6-4-6 4V5a1 1 0 011-1z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  nav: '<path d="M12 2.8l9.2 9.2-9.2 9.2L2.8 12z"/><path d="M9.2 14.6v-2.3a1.5 1.5 0 011.5-1.5h4.2M13.2 8.8l1.9 2-1.9 2"/>',
  map: '<path d="M9 4.5L3.5 6.6v13l5.5-2.1 6 2.1 5.5-2.1v-13L15 6.6z"/><path d="M9 4.5v13M15 6.6v13"/>',
  filter: '<path d="M3 6h18M6 12h12M10 18h4"/>',
  locate: '<path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.7" fill="#142b30" stroke="none"/>',
  pin: '<path d="M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/>',
  chart: '<path d="M4 18V9M10 18V4M16 18v-6M22 18H2"/>',
  logo: '<path d="M12 21s7-6.3 7-11a7 7 0 10-14 0c0 4.7 7 11 7 11z"/><path d="M9.4 10.2l1.8 1.8 3.4-3.4"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M4 8l8 5 8-5"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="9.5" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
  eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/>',
  group: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20a6.2 6.2 0 0112.4 0"/><path d="M15.5 4.9a3.4 3.4 0 010 6.2M17.6 14.4a6.2 6.2 0 013.6 5.6"/>',
  edit: '<path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
  eyeOff: '<path d="M4 4l16 16M9.6 5.4A9.7 9.7 0 0112 5.2c5.5 0 9 6 9 6a17 17 0 01-2.8 3.4M6.6 7.1A17 17 0 013 11.2s3.5 6 9 6a9.4 9.4 0 003.3-.6"/>',
};

export default function Icon({ path, size = 18, stroke = '#142b30', width = 1.7, fill = 'none' }) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} fill={fill} stroke={stroke} strokeWidth={width}
      strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: path }}
    />
  );
}
