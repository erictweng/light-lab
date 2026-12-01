export interface Study {
  slug: string;
  title: string;
  kind: '2d' | '3d';
  milestone: string;
  status: 'live' | 'soon';
  blurb: string;
}

export const STUDIES: Study[] = [
  { slug: 'room-wall', title: 'Room wall', kind: '2d', milestone: 'M1', status: 'live', blurb: 'A city wall, blinds, a street tree and a plant, in CSS and in GLSL.' },
  { slug: 'sun', title: 'Sun', kind: '3d', milestone: 'M2', status: 'live', blurb: 'A 3D city room: one sun drives sky, shadows and fog.' },
  { slug: 'cookie', title: 'Light cookie', kind: '3d', milestone: 'M3', status: 'soon', blurb: 'Blinds and leaves projected into a room.' },
  { slug: 'soft-shadows', title: 'Soft shadows + AO', kind: '3d', milestone: 'M4', status: 'soon', blurb: 'Contact gets darker, distance gets softer.' },
  { slug: 'god-rays', title: 'God rays', kind: '3d', milestone: 'M5', status: 'soon', blurb: 'Light shafts through haze.' },
];
