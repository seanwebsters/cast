/** Character Studio generation tools. */
export const TOOLS = {
  concept: { label: 'Concept art', kind: 'image', size: '1024x1024' },
  expressions: { label: 'Expression sheet', kind: 'image', size: '1536x1024' },
  turnaround: { label: 'Turnaround', kind: 'image', size: '1536x1024' },
  pose: { label: 'Pose', kind: 'image', size: '1024x1536' },
  environment: { label: 'In environment', kind: 'image', size: '1536x1024' },
  animation: { label: 'Animation prompt', kind: 'text' },
} as const;
export type Tool = keyof typeof TOOLS;
