export const ROLES = ['org_admin', 'creative_director', 'producer', 'artist', 'collaborator', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  org_admin: 'Organisation admin',
  creative_director: 'Creative director',
  producer: 'Producer',
  artist: 'Artist',
  collaborator: 'External collaborator',
  viewer: 'Viewer',
};

export const PERMISSIONS = {
  'ip.edit': 'Edit IP bible, worlds and creative rules',
  'character.edit': 'Edit character profiles and references',
  'knowledge.view': 'Read the IP knowledge base and brand bible',
  'commercial.view': 'See commercial strategy, rights and budgets',
  'asset.upload': 'Upload assets',
  'asset.edit': 'Edit asset metadata, tags and rights',
  'asset.approve': 'Approve or reject creative assets',
  'project.edit': 'Create and manage projects',
  'workflow.edit': 'Create and edit workflows',
  'workflow.run': 'Run workflows',
  generate: 'Use AI generation tools',
  'approve.spend': 'Approve significant AI spend',
  'approve.publish': 'Approve publishing and irreversible actions',
  'usage.view': 'View AI usage and costs',
  'audit.view': 'View the audit log',
  'admin.manage': 'Manage workspace, team, governance and providers',
  'admin.billing': 'Manage subscription and budgets',
} as const;
export type Permission = keyof typeof PERMISSIONS;

const ALL = Object.keys(PERMISSIONS) as Permission[];
const MATRIX: Record<Role, Permission[]> = {
  org_admin: ALL,
  creative_director: ALL.filter((p) => !p.startsWith('admin.')),
  producer: ['knowledge.view', 'commercial.view', 'asset.upload', 'asset.edit', 'project.edit', 'workflow.edit', 'workflow.run', 'generate', 'approve.spend', 'usage.view', 'audit.view'],
  artist: ['knowledge.view', 'asset.upload', 'workflow.run', 'generate'],
  collaborator: ['asset.upload'],
  viewer: ['knowledge.view'],
};

export function roleCan(role: Role, p: Permission) {
  return MATRIX[role]?.includes(p) ?? false;
}
export function permissionsFor(role: Role) {
  return MATRIX[role];
}

const RANK: Record<Role, number> = { org_admin: 5, creative_director: 4, producer: 3, artist: 2, collaborator: 1, viewer: 0 };
/** Whether `role` may decide an approval that requires `required`. Only producer and above ever decide. */
export function canDecide(role: Role, required: Role) {
  return RANK[role] >= Math.max(RANK[required], RANK.producer);
}
