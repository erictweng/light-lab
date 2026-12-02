export interface Study {
  slug: string;
  title: string;
  kind: '2d' | '3d';
  milestone: string;
  status: 'live' | 'soon';
  blurb: string;
}

export const STUDIES: Study[] = [
  { slug: 'room-wall', title: 'Window light', kind: '2d', milestone: 'M1', status: 'live', blurb: 'Window grid, blinds and leaf shadows on a bare wall, in CSS and in GLSL.' },
  { slug: 'sun', title: 'Sun', kind: '3d', milestone: 'M2', status: 'live', blurb: 'A bare 3D room: one sun drives sky, shadows and fog.' },
  { slug: 'cookie', title: 'Light cookie', kind: '3d', milestone: 'M3', status: 'live', blurb: 'Blinds and leaf dapples projected by the sun, with real soft edges.' },
  { slug: 'soft-shadows', title: 'Soft shadows + AO', kind: '3d', milestone: 'M4', status: 'live', blurb: 'Shadows soften with distance (PCSS); corners dim the sky light (AO).' },
  { slug: 'god-rays', title: 'God rays', kind: '3d', milestone: 'M5', status: 'live', blurb: 'Sunbeams in the haze, striped by the window and the leaves.' },
];
